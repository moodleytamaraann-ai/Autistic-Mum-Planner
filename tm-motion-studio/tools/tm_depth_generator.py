"""
TM Studio — 100% AI-Free Deterministic Inverse-Rendering, Video Parallax & Depth Engine (v4.0)
Driven by `tm_unified_studio_kb.db` / `tm_depth_engine.db` (zero PyTorch / zero neural networks).

Pipeline stages:
  1. Photometric Prep     : sRGB -> linear radiance + Rec.709 luminance
  2. Foreground Masking   : Color-distance + Sobel-edge + GrabCut silhouette (preserves dark subjects)
  3. Surface Reconstruction:
       - Single Photo : Frankot-Chellappa Poisson SfS + Focus + Chamfer Silhouette Volume (no dome bias)
       - Two-Photo    : StereoSGBM triangulation Z = fB / d
       - Video Clip   : DIS Optical Flow multi-frame parallax + forward-backward consistency
  4. Edge-Snap Refinement : Pure-OpenCV Guided Filter (zero ximgproc fallback blur)
  5. Spike-Clamped Normals: Sobel gradients clamped by tau_jump before normal/tangent/OBJ export
  6. 3D Export            : 16-bit/8-bit Depth, Normals, Confidence, .PLY, .SPLAT, and .OBJ Mesh\n"""

from __future__ import annotations

import argparse
import json
import sqlite3
import struct
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

try:
    from tm_reconstruction_kb import ReconstructionProcessKB
except ImportError:
    ReconstructionProcessKB = None


def _get_process_kb():
    if ReconstructionProcessKB is None:
        return None
    kb_json = Path(__file__).with_name("tm_reconstruction_process_kb.json")
    if kb_json.exists():
        return ReconstructionProcessKB(kb_json)
    return None

UNIFIED_DB_PATH = Path(__file__).with_name("tm_unified_studio_kb.db")
LEGACY_DB_PATH = Path(__file__).with_name("tm_depth_engine.db")
DB_PATH = UNIFIED_DB_PATH if UNIFIED_DB_PATH.exists() else LEGACY_DB_PATH
VIDEO_EXTS = {".mp4", ".mov", ".webm", ".avi", ".mkv", ".m4v"}


def load_db_config(
    db_path: Path = DB_PATH,
    profile_id: str = "tm_studio_v13_deterministic",
    scene_type: str = "studio_object",
    light_id: str = "studio_key_top",
) -> dict:
    """Load constants, cue weights, light profile, material bindings & validation rules."""
    cfg = {
        "gamma": 2.2,
        "luma_weights": (0.2126, 0.7152, 0.0722),
        "obsidian_floor": 12.0 / 255.0,
        "glint_suppress": 0.45,
        "ambient_ratio": 0.18,
        "light_dir": (0.15, -0.45, 0.88),
        "max_points": 550000,
        "scale_xy": 140.0,
        "scale_z": 0.5,
        "cull_dark_bg": True,
        "cue_weights": {"shading": 0.45, "radial": 0.30, "focus": 0.25},
        "tau_jump": 0.22,
        "min_front_normal": 0.98,
    }
    if not db_path.exists():
        try:
            import tm_depth_database
            tm_depth_database.build_database(db_path)
        except Exception:
            return cfg

    try:
        with sqlite3.connect(db_path) as conn:
            consts = dict(conn.execute("SELECT id, value FROM physical_constants").fetchall())
            if "srgb_gamma" in consts:
                cfg["gamma"] = float(consts["srgb_gamma"])
            if {"luma_r", "luma_g", "luma_b"} <= consts.keys():
                cfg["luma_weights"] = (consts["luma_r"], consts["luma_g"], consts["luma_b"])

            prof = conn.execute(
                "SELECT max_points, scale_xy, scale_z, cull_dark_bg FROM viewer_pipeline_profiles WHERE id = ?",
                (profile_id,),
            ).fetchone()
            if prof:
                cfg["max_points"] = max(int(prof[0]), 550000)
                cfg["scale_xy"] = float(prof[1])
                cfg["scale_z"] = float(prof[2])
                cfg["cull_dark_bg"] = bool(prof[3])

            lp = conn.execute(
                "SELECT dir_x, dir_y, dir_z, ambient_ratio FROM light_profiles WHERE id = ?",
                (light_id,),
            ).fetchone()
            if lp:
                cfg["light_dir"] = (float(lp[0]), float(lp[1]), float(lp[2]))
                cfg["ambient_ratio"] = float(lp[3])

            cw_rows = conn.execute(
                "SELECT cue_name, default_weight FROM depth_cues_weights WHERE profile_id = ? AND scene_type = ?",
                (profile_id, scene_type),
            ).fetchall()
            if cw_rows:
                cfg["cue_weights"] = {name: float(w) for name, w in cw_rows}

            for bid, pjson in conn.execute("SELECT id, override_params_json FROM material_formula_bindings").fetchall():
                params = json.loads(pjson)
                if bid == "bind_gold_brdf" and "glint_suppress" in params:
                    cfg["glint_suppress"] = float(params["glint_suppress"])
                elif bid == "bind_obsidian_cull" and "dark_floor" in params:
                    cfg["obsidian_floor"] = float(params["dark_floor"])

            vr = dict(conn.execute("SELECT id, threshold_value FROM validation_rules").fetchall())
            if "val_z_spike" in vr:
                cfg["tau_jump"] = min(float(vr["val_z_spike"]), 0.25)
            if "val_front_normal" in vr:
                cfg["min_front_normal"] = float(vr["val_front_normal"])
    except sqlite3.Error:
        pass
    return cfg


def normalize01(arr: np.ndarray) -> np.ndarray:
    lo, hi = float(arr.min()), float(arr.max())
    if hi - lo < 1e-8:
        return np.zeros_like(arr, dtype=np.float32)
    return ((arr - lo) / (hi - lo)).astype(np.float32)


def compute_linear_luminance(rgb: np.ndarray, cfg: dict) -> tuple[np.ndarray, np.ndarray]:
    """Decode sRGB to linear radiance and return (luma_linear, luma_srgb)."""
    wr, wg, wb = cfg["luma_weights"]
    srgb = rgb.astype(np.float32) / 255.0
    lin = np.power(np.clip(srgb, 0.0, 1.0), cfg["gamma"])
    luma_srgb = srgb[..., 0] * wr + srgb[..., 1] * wg + srgb[..., 2] * wb
    luma_lin = lin[..., 0] * wr + lin[..., 1] * wg + lin[..., 2] * wb
    return luma_lin.astype(np.float32), luma_srgb.astype(np.float32)


def guided_filter(guide: np.ndarray, src: np.ndarray, radius: int = 10, eps: float = 1e-3) -> np.ndarray:
    """Pure-OpenCV Guided Image Filter (He et al.) — snaps depth cleanly to RGB edges."""
    g = guide.astype(np.float32)
    p = src.astype(np.float32)
    ksize = (2 * radius + 1, 2 * radius + 1)
    mean_I = cv2.boxFilter(g, cv2.CV_32F, ksize)
    mean_p = cv2.boxFilter(p, cv2.CV_32F, ksize)
    corr_I = cv2.boxFilter(g * g, cv2.CV_32F, ksize)
    corr_Ip = cv2.boxFilter(g * p, cv2.CV_32F, ksize)
    var_I = np.maximum(0.0, corr_I - mean_I * mean_I)
    cov_Ip = corr_Ip - mean_I * mean_p
    a = cov_Ip / (var_I + eps)
    b = mean_p - a * mean_I
    mean_a = cv2.boxFilter(a, cv2.CV_32F, ksize)
    mean_b = cv2.boxFilter(b, cv2.CV_32F, ksize)
    return (mean_a * g + mean_b).astype(np.float32)


def compute_focus_cue(luma_srgb: np.ndarray) -> np.ndarray:
    """Shape from Focus via local Laplacian variance S = Var(Laplacian(Y))."""
    lap = cv2.Laplacian(luma_srgb, cv2.CV_32F, ksize=3)
    mean_sq = cv2.boxFilter(lap * lap, -1, (19, 19))
    sq_mean = cv2.boxFilter(lap, -1, (19, 19)) ** 2
    var_map = np.maximum(0.0, mean_sq - sq_mean)
    focus = cv2.GaussianBlur(np.sqrt(var_map), (21, 21), 0)
    return normalize01(focus)


def frankot_chellappa_poisson(p: np.ndarray, q: np.ndarray) -> np.ndarray:
    """Integrate surface slopes (p, q) into continuous heightfield Z via FFT."""
    h, w = p.shape
    wx = np.fft.fftfreq(w)[None, :] * 2.0 * np.pi
    wy = np.fft.fftfreq(h)[:, None] * 2.0 * np.pi
    denom = wx * wx + wy * wy
    denom[0, 0] = 1.0

    fp = np.fft.fft2(p)
    fq = np.fft.fft2(q)
    fz = (-1j * wx * fp - 1j * wy * fq) / denom
    fz[0, 0] = 0.0
    z = np.fft.ifft2(fz).real.astype(np.float32)
    return normalize01(z)


def compute_poisson_shading_cue(luma_lin: np.ndarray, rgb: np.ndarray, cfg: dict) -> tuple[np.ndarray, np.ndarray]:
    """Deterministic Shape-from-Shading with specular glint suppression."""
    rf, gf, bf = rgb[..., 0].astype(np.float32), rgb[..., 1].astype(np.float32), rgb[..., 2].astype(np.float32)
    c_max = np.maximum(np.maximum(rf, gf), bf) / 255.0
    c_min = np.minimum(np.minimum(rf, gf), bf) / 255.0
    sat = np.where(c_max > 1e-5, (c_max - c_min) / np.maximum(c_max, 1e-5), 0.0)
    glint_mask = (luma_lin > 0.78) & (sat < 0.25)

    clean_luma = luma_lin.copy()
    if np.any(glint_mask):
        med = cv2.medianBlur((clean_luma * 255.0).astype(np.uint8), 7).astype(np.float32) / 255.0
        a = max(cfg["glint_suppress"], 0.60)
        clean_luma[glint_mask] = (1.0 - a) * clean_luma[glint_mask] + a * med[glint_mask]

    gx = cv2.Sobel(clean_luma, cv2.CV_32F, 1, 0, ksize=3) * 0.25
    gy = cv2.Sobel(clean_luma, cv2.CV_32F, 0, 1, ksize=3) * 0.25
    z_poisson = frankot_chellappa_poisson(-gx, -gy)
    z_rad = normalize01(np.maximum(clean_luma - cfg["ambient_ratio"] * 0.5, 0.0))
    return normalize01(0.55 * z_poisson + 0.45 * z_rad), glint_mask


def compute_silhouette_volume_prior(
    h: int, w: int, scene_type: str, fg_mask: np.ndarray | None = None
) -> np.ndarray:
    """
    Replace generic circular dome prior with Chamfer Distance Transform silhouette volume
    for studio objects/portraits, or ground-plane perspective for outdoor horizons.
    """
    if scene_type == "outdoor_horizon":
        yy, _ = np.mgrid[0:h, 0:w].astype(np.float32)
        y_horizon = h * 0.25
        return np.clip((yy - y_horizon) / max(h - y_horizon, 1.0), 0.0, 1.0).astype(np.float32)

    if fg_mask is not None and np.any(fg_mask):
        dist = cv2.distanceTransform(fg_mask.astype(np.uint8), cv2.DIST_L2, 5)
        vol = np.sqrt(normalize01(dist))
        return cv2.GaussianBlur(vol, (15, 15), 0).astype(np.float32)

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = (xx - w * 0.5) / (h * 0.5)
    ny = (yy - h * 0.5) / (h * 0.5)
    return np.clip(1.0 - np.sqrt(nx * nx + ny * ny) * 0.85, 0.0, 1.0).astype(np.float32)


def compute_stereo_depth(left_rgb: np.ndarray, right_rgb: np.ndarray, f_px: float = 1303.68, baseline_m: float = 0.06) -> np.ndarray:
    """Two-photo deterministic StereoSGBM triangulation Z = fB / d."""
    gL = cv2.cvtColor(left_rgb, cv2.COLOR_RGB2GRAY)
    gR = cv2.cvtColor(right_rgb, cv2.COLOR_RGB2GRAY)
    stereo = cv2.StereoSGBM_create(
        minDisparity=0,
        numDisparities=96,
        blockSize=7,
        P1=8 * 7 * 7,
        P2=32 * 7 * 7,
        mode=cv2.STEREO_SGBM_MODE_SGBM_3WAY,
    )
    disp = stereo.compute(gL, gR).astype(np.float32) / 16.0
    disp = np.maximum(disp, 1.0)
    z_metric = (f_px * baseline_m) / disp
    inv_z = 1.0 / np.maximum(z_metric, 1e-3)
    return normalize01(inv_z)


def compute_video_parallax_depth(
    rgb_a: np.ndarray, rgb_b: np.ndarray, cfg: dict
) -> tuple[np.ndarray, np.ndarray]:
    """
    100% AI-free Multi-Frame Video Parallax Depth via DIS Optical Flow + Forward-Backward Consistency.
    Adjacent video frames with camera/subject motion provide real geometric parallax without AI.
    """
    gA = cv2.cvtColor(rgb_a, cv2.COLOR_RGB2GRAY)
    gB = cv2.cvtColor(rgb_b, cv2.COLOR_RGB2GRAY)
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    flow_fwd = dis.calc(gA, gB, None)
    flow_bwd = dis.calc(gB, gA, None)

    # Subtract global camera rotation/translation median to isolate parallax relief
    med_u = float(np.median(flow_fwd[..., 0]))
    med_v = float(np.median(flow_fwd[..., 1]))
    rel_u = flow_fwd[..., 0] - med_u
    rel_v = flow_fwd[..., 1] - med_v
    parallax = np.hypot(rel_u, rel_v)

    # Forward-backward consistency confidence
    fb_err = np.hypot(flow_fwd[..., 0] + flow_bwd[..., 0], flow_fwd[..., 1] + flow_bwd[..., 1])
    conf = np.exp(-fb_err * 0.45).astype(np.float32)
    conf = np.clip(conf, 0.15, 0.96)

    # Clamp 8px border flow spikes and suppress 1px grid-line spikes before guided snap
    b = 8
    if parallax.shape[0] > 2 * b and parallax.shape[1] > 2 * b:
        parallax[:b, :] = parallax[b:b+1, :]
        parallax[-b:, :] = parallax[-b-1:-b, :]
        parallax[:, :b] = parallax[:, b:b+1]
        parallax[:, -b:] = parallax[:, -b-1:-b]
    parallax = cv2.medianBlur(parallax.astype(np.float32), 5)
    _, luma_srgb = compute_linear_luminance(rgb_a, cfg)
    d_parallax = normalize01(parallax)
    d_guided = guided_filter(luma_srgb, d_parallax, radius=8, eps=1.5e-3)
    return np.clip(d_guided, 0.0, 1.0).astype(np.float32), conf


def segment_subject(rgb: np.ndarray) -> np.ndarray:
    """
    Deterministic subject segmentation (no learned model).
    1. Border colour model: pixels near the image edge are treated as backdrop.
    2. Saliency = colour distance from the backdrop colour + edge energy.
    3. Otsu split of saliency gives a probable subject; an area-weighted centre seed picks the object.
    4. GrabCut refines that seed with a colour model of subject and backdrop, then keeps the
       component holding the seed and fills its holes. Runs at ~384 px and is upsampled.
    """
    h, w = rgb.shape[:2]
    s = 384.0 / max(h, w)
    sw, sh = max(64, int(round(w * s))), max(64, int(round(h * s)))
    small = cv2.resize(rgb, (sw, sh), interpolation=cv2.INTER_AREA)
    f = small.astype(np.float32) / 255.0

    b = max(4, min(sw, sh) // 12)
    border = np.concatenate([f[:b].reshape(-1, 3), f[-b:].reshape(-1, 3),
                             f[:, :b].reshape(-1, 3), f[:, -b:].reshape(-1, 3)], axis=0)
    # Backdrop = several colours (k-means on the border), so a table and a wall both count as backdrop.
    kcount = 4 if len(border) > 64 else 1
    if kcount > 1:
        crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5)
        _, _, centres = cv2.kmeans(border.astype(np.float32), kcount, None, crit, 3, cv2.KMEANS_PP_CENTERS)
    else:
        centres = np.median(border, axis=0, keepdims=True)
    dist = np.min(np.stack([np.linalg.norm(f - c.reshape(1, 1, 3), axis=-1) for c in centres], 0), 0)

    gray = cv2.cvtColor(small, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255.0
    edge = np.hypot(cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3), cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3))
    edge = cv2.GaussianBlur(edge, (5, 5), 0)
    sal = dist / max(float(np.percentile(dist, 99)), 1e-6) + 0.5 * edge / max(float(np.percentile(edge, 99)), 1e-6)
    sal = np.clip(sal, 0, 2).astype(np.float32)
    sal8 = np.clip(sal / 2.0 * 255, 0, 255).astype(np.uint8)
    otsu, _ = cv2.threshold(sal8, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    prob_fg = (sal8 > otsu).astype(np.uint8)

    yy, xx = np.mgrid[0:sh, 0:sw].astype(np.float32)
    cx, cy = sw * 0.5, sh * 0.5
    centre_w = np.exp(-(((xx - cx) / (sw * 0.35)) ** 2 + ((yy - cy) / (sh * 0.4)) ** 2))
    cand = (prob_fg > 0).astype(np.uint8)
    n, lab, stats, cents = cv2.connectedComponentsWithStats(cand, connectivity=8)
    if n <= 1:
        return np.ones((h, w), dtype=bool)
    score = [(float(stats[i, cv2.CC_STAT_AREA]) * float(centre_w[lab == i].mean()) if i > 0 else -1.0) for i in range(n)]
    seed = int(np.argmax(score))
    seed_mask = (lab == seed)

    gc = np.full((sh, sw), cv2.GC_PR_BGD, np.uint8)
    gc[prob_fg > 0] = cv2.GC_PR_FGD
    dil = cv2.dilate(seed_mask.astype(np.uint8), np.ones((7, 7), np.uint8)).astype(bool)
    eroded = cv2.erode(seed_mask.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool)
    gc[dil] = cv2.GC_PR_FGD
    gc[eroded] = cv2.GC_FGD
    gc[:b, :] = cv2.GC_BGD; gc[-b:, :] = cv2.GC_BGD; gc[:, :b] = cv2.GC_BGD; gc[:, -b:] = cv2.GC_BGD
    bgd, fgd = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
    cv2.grabCut(small, gc, None, bgd, fgd, 6, cv2.GC_INIT_WITH_MASK)
    fg = ((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD)).astype(np.uint8)

    n2, lab2, st2, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    if n2 > 1:
        counts = np.bincount(lab2[seed_mask & (fg > 0)].ravel(), minlength=n2) if (seed_mask & (fg > 0)).any() else np.zeros(n2, int)
        counts[0] = -1
        keep_id = int(np.argmax(counts)) if counts.max() > 0 else int(np.argmax(st2[1:, cv2.CC_STAT_AREA]) + 1)
        fg = (lab2 == keep_id).astype(np.uint8)
    # fill holes (flood the backdrop from the border; anything not reached is the subject)
    inv = (1 - fg).astype(np.uint8)
    flood = inv.copy(); ff = np.zeros((sh + 2, sw + 2), np.uint8)
    cv2.floodFill(flood, ff, (0, 0), 2)
    fg = np.where(flood == 2, 0, 1).astype(np.uint8)
    full = cv2.resize(fg, (w, h), interpolation=cv2.INTER_NEAREST).astype(bool)
    return full


def compute_adaptive_fg_mask(
    luma_srgb: np.ndarray, base_floor: float, use_grabcut: bool = False, rgb: np.ndarray | None = None
) -> np.ndarray:
    """
    Color-distance + Sobel-edge + optional GrabCut foreground isolation.
    Preserves dark/obsidian subjects instead of culling by luminance alone.
    """
    h, w = luma_srgb.shape
    ps = max(8, min(h, w) // 20)
    corners_luma = np.concatenate([
        luma_srgb[:ps, :ps].ravel(),
        luma_srgb[:ps, -ps:].ravel(),
        luma_srgb[-ps:, :ps].ravel(),
        luma_srgb[-ps:, -ps:].ravel(),
    ])
    bg_luma = float(np.percentile(corners_luma, 90))

    gx = cv2.Sobel(luma_srgb, cv2.CV_32F, 1, 0, ksize=3) * 0.25
    gy = cv2.Sobel(luma_srgb, cv2.CV_32F, 0, 1, ksize=3) * 0.25
    edge_energy = cv2.GaussianBlur(np.hypot(gx, gy), (11, 11), 0)
    support = None  # pixels whose colour differs from the backdrop (set below for RGB input)

    if rgb is not None:
        rgb_f = rgb.astype(np.float32) / 255.0
        top_patches = np.concatenate([
            rgb_f[:ps, :ps].reshape(-1, 3),
            rgb_f[:ps, -ps:].reshape(-1, 3),
        ], axis=0)
        bot_patches = np.concatenate([
            rgb_f[-ps:, :ps].reshape(-1, 3),
            rgb_f[-ps:, -ps:].reshape(-1, 3),
        ], axis=0)
        corner_patches = np.concatenate([top_patches, bot_patches], axis=0)
        bg_rgb = np.median(corner_patches, axis=0)
        bg_top = np.median(top_patches, axis=0)
        bg_bot = np.median(bot_patches, axis=0)
        bg_std = float(np.std(np.linalg.norm(corner_patches - bg_rgb, axis=-1)))
        # Uniform studio backdrop: separate the subject by colour distance from the corners.
        # Busy real-world backdrop (desk/room/outdoor, bg_std > 0.085): colour distance cannot separate
        # the subject. Keeping the whole frame flattened the subject into the room, so isolate it with
        # GrabCut instead (use --keep-bg to keep the whole frame).
        if bg_std > 0.085:
            mask = segment_subject(rgb)
            use_grabcut = False  # already segmented
        else:
            dist_all = np.linalg.norm(rgb_f - bg_rgb, axis=-1)
            dist_top = np.linalg.norm(rgb_f - bg_top, axis=-1)
            dist_bot = np.linalg.norm(rgb_f - bg_bot, axis=-1)
            color_dist = np.minimum(dist_all, np.minimum(dist_top, dist_bot))
            color_thresh = float(np.clip(bg_std * 2.8, 0.085, 0.16))
            sat = np.max(rgb_f, axis=-1) - np.min(rgb_f, axis=-1)
            soft_floor_shadow = (color_dist < 0.18) & (sat < 0.06) & (edge_energy < 0.045)
            support = color_dist > color_thresh
            mask = (support | (edge_energy > 0.04)) & (~soft_floor_shadow)
    else:
        thresh = max(base_floor, bg_luma + 0.03) if bg_luma < 0.25 else base_floor
        mask = (luma_srgb >= thresh) | (edge_energy > 0.035)

    mask_u8 = cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((11, 11), np.uint8))
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(mask_u8, connectivity=8)
    if num_labels > 1:
        areas = stats[1:, cv2.CC_STAT_AREA]
        min_area = max(64, int(float(areas.max()) * 0.05)) if len(areas) else 64
        keep = np.zeros(num_labels, dtype=bool)
        for lbl_idx, area in enumerate(areas, start=1):
            if area >= min_area:
                keep[lbl_idx] = True
        mask_u8 = keep[labels].astype(np.uint8)

    # Fill any interior holes inside foreground silhouettes so subjects never get Swiss-cheese cutouts
    contours, _ = cv2.findContours(mask_u8, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    filled = np.zeros_like(mask_u8)
    if contours:
        cv2.drawContours(filled, contours, -1, 1, thickness=cv2.FILLED)
        mask = filled.astype(bool)
    else:
        mask = mask_u8.astype(bool)

    # The blurred edge term spreads the mask ~5 px past the real outline, which exported a ring of
    # backdrop pixels at backdrop depth (a floating halo). In the outer band keep only pixels whose
    # colour differs from the backdrop; the interior is untouched so similar-coloured subjects survive.
    if support is not None:
        core = cv2.erode(mask.astype(np.uint8), np.ones((11, 11), np.uint8)).astype(bool)
        trimmed = mask & (support | core)
        if np.count_nonzero(trimmed) >= 500:
            mask = trimmed

    if use_grabcut and rgb is not None:
        # --grabcut: segment the subject explicitly (colour/edge seed + GrabCut refinement)
        seg = segment_subject(rgb)
        if np.count_nonzero(seg) > 500:
            mask = seg

    if np.count_nonzero(mask) < 500:
        mask = np.ones((h, w), dtype=bool)
    return mask


def refine_and_compose_depth(
    rgb: np.ndarray,
    cfg: dict,
    scene_type: str = "studio_object",
    bilateral_strength: float = 1.0,
    right_rgb: np.ndarray | None = None,
    fg_mask: np.ndarray | None = None,
) -> tuple[np.ndarray, np.ndarray]:
    """Run deterministic cues, weighted composition D = sum(w_i * D_i), and Guided Filter edge snap."""
    h, w, _ = rgb.shape
    luma_lin, luma_srgb = compute_linear_luminance(rgb, cfg)
    if fg_mask is None:
        fg_mask = compute_adaptive_fg_mask(luma_srgb, cfg["obsidian_floor"], rgb=rgb)

    if right_rgb is not None:
        raw_depth = compute_stereo_depth(rgb, right_rgb)
        base_conf = np.full((h, w), 0.90, dtype=np.float32)
    else:
        d_shading, glint_mask = compute_poisson_shading_cue(luma_lin, rgb, cfg)
        d_focus = compute_focus_cue(luma_srgb)
        d_vol = compute_silhouette_volume_prior(h, w, scene_type, fg_mask=fg_mask)

        cw = cfg["cue_weights"]
        w_s = cw.get("shading", 0.45)
        w_f = cw.get("focus", 0.25)
        w_g = cw.get("radial", cw.get("perspective", 0.30))
        w_sum = max(w_s + w_f + w_g, 1e-6)
        raw_depth = (w_s * d_shading + w_f * d_focus + w_g * d_vol) / w_sum

        base_conf = np.full((h, w), 0.68, dtype=np.float32)
        base_conf[glint_mask] = 0.35
        base_conf[~fg_mask] = 0.20

    if bilateral_strength > 0:
        radius = max(4, int(round(10 * bilateral_strength)))
        refined = guided_filter(luma_srgb, raw_depth, radius=radius, eps=1.5e-3)
    else:
        refined = raw_depth

    return np.clip(refined, 0.0, 1.0).astype(np.float32), base_conf


def compute_normal_and_tangent_basis(
    depth: np.ndarray, tau_jump: float = 0.22
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Compute spike-clamped surface normals & tangent basis (prevents high-frequency ridges)."""
    d_smooth = cv2.GaussianBlur(depth.astype(np.float32), (5, 5), 0.85)
    dz_dx = np.clip(cv2.Sobel(d_smooth, cv2.CV_32F, 1, 0, ksize=3) * 0.25, -tau_jump, tau_jump) * 2.2
    dz_dy = np.clip(cv2.Sobel(d_smooth, cv2.CV_32F, 0, 1, ksize=3) * 0.25, -tau_jump, tau_jump) * 2.2
    ones = np.ones_like(depth, dtype=np.float32)
    zeros = np.zeros_like(depth, dtype=np.float32)

    n = np.stack([-dz_dx, -dz_dy, ones], axis=-1)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)

    tx = np.stack([ones, zeros, dz_dx], axis=-1)
    tx /= np.maximum(np.linalg.norm(tx, axis=-1, keepdims=True), 1e-6)

    ty = np.cross(n, tx)
    ty /= np.maximum(np.linalg.norm(ty, axis=-1, keepdims=True), 1e-6)
    return n, tx, ty


def validate_reconstruction(depth: np.ndarray, normals: np.ndarray, cfg: dict) -> dict:
    """Run DB validation_rules: Z-spike check and front-facing normal ratio."""
    dz_dx = cv2.Sobel(depth, cv2.CV_32F, 1, 0, ksize=3) * 0.25
    dz_dy = cv2.Sobel(depth, cv2.CV_32F, 0, 1, ksize=3) * 0.25
    grad_mag = np.hypot(dz_dx, dz_dy)
    spike_ratio = float(np.mean(grad_mag > cfg["tau_jump"]))
    front_ratio = float(np.mean(normals[..., 2] > 0.0))
    return {
        "spike_ratio": spike_ratio,
        "front_normal_ratio": front_ratio,
        "valid_normals": front_ratio >= cfg["min_front_normal"],
    }


def basis_to_quaternion_u8(tx: np.ndarray, ty: np.ndarray, n: np.ndarray) -> np.ndarray:
    r00, r10, r20 = tx[..., 0], tx[..., 1], tx[..., 2]
    r01, r11, r21 = ty[..., 0], ty[..., 1], ty[..., 2]
    r02, r12, r22 = n[..., 0], n[..., 1], n[..., 2]

    qw = np.sqrt(np.maximum(1e-6, 1.0 + r00 + r11 + r22)) * 0.5
    qx = np.copysign(np.sqrt(np.maximum(1e-6, 1.0 + r00 - r11 - r22)) * 0.5, r21 - r12)
    qy = np.copysign(np.sqrt(np.maximum(1e-6, 1.0 - r00 + r11 - r22)) * 0.5, r02 - r20)
    qz = np.copysign(np.sqrt(np.maximum(1e-6, 1.0 - r00 - r11 + r22)) * 0.5, r10 - r01)

    q = np.stack([qw, qx, qy, qz], axis=-1)
    q /= np.maximum(np.linalg.norm(q, axis=-1, keepdims=True), 1e-6)
    return np.clip(np.round(q * 128.0 + 128.0), 0, 255).astype(np.uint8)


def export_maps(
    depth: np.ndarray, normals: np.ndarray, confidence: np.ndarray, out_dir: Path, stem: str
) -> tuple[Path, Path, Path, Path]:
    p16 = out_dir / f"{stem}_depth_16bit.png"
    p8 = out_dir / f"{stem}_depth_8bit.png"
    pn = out_dir / f"{stem}_normals.png"
    pc = out_dir / f"{stem}_confidence.png"

    cv2.imwrite(str(p16), np.round(depth * 65535.0).astype(np.uint16))
    cv2.imwrite(str(p8), np.round(depth * 255.0).astype(np.uint8))
    cv2.imwrite(str(pc), np.round(confidence * 255.0).astype(np.uint8))

    n_vis = np.clip((normals * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    cv2.imwrite(str(pn), cv2.cvtColor(n_vis, cv2.COLOR_RGB2BGR))
    return p16, p8, pn, pc


def sample_point_cloud(
    rgb: np.ndarray,
    depth: np.ndarray,
    normals: np.ndarray,
    tx: np.ndarray,
    ty: np.ndarray,
    cfg: dict,
    cull_bg: bool | None = None,
    use_grabcut: bool = False,
    confidence: np.ndarray | None = None,
    fg_mask: np.ndarray | None = None,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, dict]:
    try:
        import tm_visual_fidelity as vfe
    except ImportError:
        vfe = None

    h, w = depth.shape
    _, luma_srgb = compute_linear_luminance(rgb, cfg)
    conf_map = confidence if confidence is not None else np.ones((h, w), dtype=np.float32)

    use_cull = cfg["cull_dark_bg"] if cull_bg is None else cull_bg
    if fg_mask is not None:
        mask = fg_mask if use_cull else np.ones((h, w), dtype=bool)
    else:
        mask = (
            compute_adaptive_fg_mask(luma_srgb, cfg["obsidian_floor"], use_grabcut=use_grabcut, rgb=rgb)
            if use_cull
            else np.ones((h, w), dtype=bool)
        )
    mask = mask & (conf_map >= 0.05)

    if vfe is not None:
        fidelity = vfe.analyze_spatial_importance(luma_srgb, depth, conf_map, mask)
        budget_map = fidelity["budget"]
        curv_map = fidelity["curvature"]
    else:
        gx = cv2.Sobel(luma_srgb, cv2.CV_32F, 1, 0, ksize=3) * 0.25
        gy = cv2.Sobel(luma_srgb, cv2.CV_32F, 0, 1, ksize=3) * 0.25
        budget_map = normalize01(np.hypot(gx, gy))
        curv_map = np.zeros_like(budget_map)

    max_pts = cfg["max_points"]
    n_fg = int(np.count_nonzero(mask))
    stride = 1.0
    if n_fg > max_pts and n_fg > 0:
        stride = float(np.sqrt(n_fg / float(max_pts)))
        gh = max(32, int(round(h / stride)))
        gw = max(32, int(round(w / stride)))
        gy = np.linspace(0, h - 1, gh).round().astype(np.int32)
        gx = np.linspace(0, w - 1, gw).round().astype(np.int32)
        yy_g, xx_g = np.meshgrid(gy, gx, indexing="ij")
        keep_g = mask[yy_g, xx_g]
        ys, xs = yy_g[keep_g], xx_g[keep_g]
    else:
        ys, xs = np.where(mask)

    aspect = h / float(w)
    scale_xy = cfg["scale_xy"]
    px = ((xs.astype(np.float32) / w) - 0.5) * (640.0 / scale_xy)
    py = ((ys.astype(np.float32) / h) - 0.5) * (640.0 * aspect / scale_xy)
    pz = (depth[ys, xs] - 0.5) * (1.0 / max(cfg["scale_z"], 1e-4))

    pixel_pitch = ((640.0 / scale_xy) / float(w)) * max(1.0, stride)
    base_xy = float(pixel_pitch * 0.82)
    base_z = float(pixel_pitch * 0.35)

    xyz = np.stack([px, py, pz], axis=-1)
    nrms = normals[ys, xs]
    colors = rgb[ys, xs]
    quats = basis_to_quaternion_u8(tx[ys, xs], ty[ys, xs], nrms)
    scales = (
        vfe.compute_anisotropic_splat_scales(
            budget_map[ys, xs], curv_map[ys, xs], base_xy=base_xy, base_z=base_z
        )
        if vfe is not None
        else np.tile(np.array([[base_xy, base_xy, base_z]], dtype=np.float32), (len(ys), 1))
    )
    alphas = np.clip(np.round(165.0 + 90.0 * conf_map[ys, xs]), 140, 255).astype(np.uint8)
    stats = {
        "mean_budget": float(np.mean(budget_map[ys, xs])) if len(ys) else 0.0,
        "mean_curvature": float(np.mean(curv_map[ys, xs])) if len(ys) else 0.0,
    }
    return xyz, nrms, colors, quats, scales, alphas, stats


def export_ply(xyz: np.ndarray, colors: np.ndarray, out_path: Path, normals: np.ndarray | None = None) -> Path:
    has_n = normals is not None and len(normals) == len(xyz)
    n_props = "property float nx\nproperty float ny\nproperty float nz\n" if has_n else ""
    header = (
        "ply\n"
        "format ascii 1.0\n"
        f"element vertex {len(xyz)}\n"
        "property float x\n"
        "property float y\n"
        "property float z\n"
        f"{n_props}"
        "property uchar red\n"
        "property uchar green\n"
        "property uchar blue\n"
        "end_header\n"
    )
    with out_path.open("w", encoding="utf-8") as f:
        f.write(header)
        if has_n:
            for (x, y, z), (nx, ny, nz), (r, g, b) in zip(xyz, normals, colors):
                f.write(f"{x:.5f} {y:.5f} {z:.5f} {nx:.4f} {ny:.4f} {nz:.4f} {int(r)} {int(g)} {int(b)}\n")
        else:
            for (x, y, z), (r, g, b) in zip(xyz, colors):
                f.write(f"{x:.5f} {y:.5f} {z:.5f} {int(r)} {int(g)} {int(b)}\n")
    return out_path


def export_splat(
    xyz: np.ndarray,
    colors: np.ndarray,
    quats: np.ndarray,
    out_path: Path,
    scales: np.ndarray | None = None,
    alphas: np.ndarray | None = None,
) -> Path:
    with out_path.open("wb") as f:
        for i, ((x, y, z), (r, g, b), (qw, qx, qy, qz)) in enumerate(zip(xyz, colors, quats)):
            sx, sy, sz = (float(scales[i, 0]), float(scales[i, 1]), float(scales[i, 2])) if scales is not None else (0.018, 0.018, 0.005)
            al = int(alphas[i]) if alphas is not None else 235
            f.write(
                struct.pack(
                    "<3f3f4B4B",
                    float(x), float(y), float(z),
                    sx, sy, sz,
                    int(r), int(g), int(b), al,
                    int(qw), int(qx), int(qy), int(qz),
                )
            )
    return out_path


def export_obj_mesh(
    depth: np.ndarray,
    normals: np.ndarray,
    fg_mask: np.ndarray,
    out_path: Path,
    grid_w: int = 240,
    z_scale: float = 0.65,
) -> Path:
    """Triangulate foreground depth map into a smooth-normal .OBJ mesh for WebGL2 PBR / Cycles."""
    h, w = depth.shape
    grid_h = max(32, int(round(grid_w * (h / float(w)))))
    d_small = cv2.resize(depth, (grid_w, grid_h), interpolation=cv2.INTER_LINEAR)
    m_small = cv2.resize(fg_mask.astype(np.uint8), (grid_w, grid_h), interpolation=cv2.INTER_NEAREST) > 0
    n_small = cv2.resize(normals, (grid_w, grid_h), interpolation=cv2.INTER_LINEAR)

    aspect = h / float(w)
    vert_idx = np.full((grid_h, grid_w), -1, dtype=np.int32)
    lines = ["# Think Mechanics Deterministic Depth Mesh\n"]
    v_count = 0

    for y in range(grid_h):
        ny = (y / float(grid_h - 1) - 0.5) * 2.0 * aspect
        v_coord = 1.0 - y / float(grid_h - 1)
        for x in range(grid_w):
            if not m_small[y, x]:
                continue
            nx_pos = (x / float(grid_w - 1) - 0.5) * 2.0
            u_coord = x / float(grid_w - 1)
            pz = float(d_small[y, x]) * z_scale
            nn = n_small[y, x]
            nl = float(np.linalg.norm(nn)) or 1.0
            v_count += 1
            vert_idx[y, x] = v_count
            lines.append(f"v {nx_pos:.5f} {-ny:.5f} {pz:.5f}\n")
            lines.append(f"vt {u_coord:.5f} {v_coord:.5f}\n")
            lines.append(f"vn {nn[0]/nl:.5f} {-nn[1]/nl:.5f} {nn[2]/nl:.5f}\n")

    for y in range(grid_h - 1):
        for x in range(grid_w - 1):
            a = vert_idx[y, x]
            b = vert_idx[y, x + 1]
            c = vert_idx[y + 1, x]
            d = vert_idx[y + 1, x + 1]
            if a > 0 and b > 0 and c > 0:
                lines.append(f"f {a}/{a}/{a} {c}/{c}/{c} {b}/{b}/{b}\n")
            if b > 0 and c > 0 and d > 0:
                lines.append(f"f {b}/{b}/{b} {c}/{c}/{c} {d}/{d}/{d}\n")

    out_path.write_text("".join(lines), encoding="utf-8")
    return out_path


def process_image(
    input_path: Path,
    out_dir: Path,
    scene_type: str = "studio_object",
    bilateral_strength: float = 1.0,
    cull_bg: bool | None = None,
    use_grabcut: bool = False,
    stereo_right_path: Path | None = None,
    db_path: Path | None = None,
    max_points: int | None = None,
) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    active_db = db_path if db_path is not None else (UNIFIED_DB_PATH if UNIFIED_DB_PATH.exists() else LEGACY_DB_PATH)
    cfg = load_db_config(db_path=active_db, scene_type=scene_type)
    if max_points is not None and max_points > 0:
        cfg["max_points"] = int(max_points)

    rgb = np.array(Image.open(input_path).convert("RGB"), dtype=np.uint8)
    right_rgb = np.array(Image.open(stereo_right_path).convert("RGB"), dtype=np.uint8) if stereo_right_path else None
    _, luma_srgb = compute_linear_luminance(rgb, cfg)
    fg_mask = (
        compute_adaptive_fg_mask(luma_srgb, cfg["obsidian_floor"], use_grabcut=use_grabcut, rgb=rgb)
        if (cfg["cull_dark_bg"] if cull_bg is None else cull_bg)
        else np.ones(luma_srgb.shape, dtype=bool)
    )

    depth, confidence = refine_and_compose_depth(
        rgb, cfg, scene_type=scene_type, bilateral_strength=bilateral_strength, right_rgb=right_rgb, fg_mask=fg_mask
    )
    normals, tx, ty = compute_normal_and_tangent_basis(depth, tau_jump=cfg["tau_jump"])
    val = validate_reconstruction(depth, normals, cfg)

    stem = input_path.stem
    p16, p8, pn, pc = export_maps(depth, normals, confidence, out_dir, stem)
    xyz, nrms, colors, quats, scales, alphas, vfe_stats = sample_point_cloud(
        rgb, depth, normals, tx, ty, cfg, cull_bg=cull_bg, use_grabcut=use_grabcut, confidence=confidence, fg_mask=fg_mask
    )

    ply_path = export_ply(xyz, colors, out_dir / f"{stem}_cloud.ply", normals=nrms)
    splat_path = export_splat(xyz, colors, quats, out_dir / f"{stem}_cloud.splat", scales=scales, alphas=alphas)
    obj_path = export_obj_mesh(depth, normals, fg_mask, out_dir / f"{stem}_mesh.obj")

    print(f"[TM Deterministic Depth v4.0] Exported {len(xyz):,} points ({scene_type}):")
    print(f"  - Validation   : spike_ratio={val['spike_ratio']:.4f}, front_normals={val['front_normal_ratio']:.4f}, detail_budget={vfe_stats['mean_budget']:.3f}, curvature={vfe_stats['mean_curvature']:.3f}")
    print(f"  - 16-bit Depth : {p16}")
    print(f"  -  8-bit Depth : {p8}")
    print(f"  - Normal Map   : {pn}")
    print(f"  - Confidence   : {pc}")
    print(f"  -  ASCII .PLY  : {ply_path}")
    print(f"  - Binary .SPLAT: {splat_path}")
    print(f"  - 3D .OBJ Mesh : {obj_path}")


def process_video(
    video_path: Path,
    out_dir: Path,
    scene_type: str = "studio_object",
    cull_bg: bool | None = None,
    use_grabcut: bool = False,
    db_path: Path | None = None,
    max_points: int | None = None,
    max_keyframes: int = 48,
    frame_step: int = 4,
) -> None:
    """
    100% AI-free Multi-Frame Video Parallax Pipeline:
    Samples keyframes, computes DIS Optical Flow parallax + forward-backward consistency,
    and exports fused hero 3D .PLY / .SPLAT / .OBJ + per-keyframe depth maps.
    """
    out_dir.mkdir(parents=True, exist_ok=True)
    active_db = db_path if db_path is not None else (UNIFIED_DB_PATH if UNIFIED_DB_PATH.exists() else LEGACY_DB_PATH)
    cfg = load_db_config(db_path=active_db, scene_type=scene_type)
    if max_points is not None and max_points > 0:
        cfg["max_points"] = int(max_points)

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise RuntimeError(f"Could not open video: {video_path}")

    # Pass 1: brightness scan. Black frames (e.g. title or fade-in) carry no depth and are skipped.
    brightness = []
    while True:
        ok, bgr = cap.read()
        if not ok:
            break
        brightness.append(float(cv2.cvtColor(cv2.resize(bgr, (160, 90)), cv2.COLOR_BGR2GRAY).mean()))
    valid = [i for i, m in enumerate(brightness) if m > 3.0]
    if len(valid) < 2:
        cap.release()
        raise RuntimeError(f"Video {video_path} has fewer than 2 non-black frames ({len(valid)} found).")
    # Uniform keyframes across the valid span of the whole video.
    n_keep = min(max_keyframes, len(valid))
    picks = sorted({valid[int(round(k * (len(valid) - 1) / max(1, n_keep - 1)))] for k in range(n_keep)})
    # Pass 2: decode the selected frames only.
    want = set(picks)
    frames: list[np.ndarray] = []
    cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
    idx = 0
    while len(frames) < len(picks):
        ok, bgr = cap.read()
        if not ok:
            break
        if idx in want:
            rgb_f = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            long_side = max(rgb_f.shape[:2])
            if long_side > 960:  # keep memory bounded across the whole video
                sc = 960.0 / long_side
                rgb_f = cv2.resize(rgb_f, (int(rgb_f.shape[1] * sc), int(rgb_f.shape[0] * sc)), interpolation=cv2.INTER_AREA)
            frames.append(rgb_f)
        idx += 1
    cap.release()
    # Crop letterbox / pillarbox bars: columns and rows that stay black across the kept frames.
    stack = np.stack([cv2.cvtColor(f, cv2.COLOR_RGB2GRAY) for f in frames]).astype(np.float32)
    col_on = np.where(stack.mean(axis=(0, 1)) > 3.0)[0]
    row_on = np.where(stack.mean(axis=(0, 2)) > 3.0)[0]
    if col_on.size > 16 and row_on.size > 16:
        x0, x1 = int(col_on[0]), int(col_on[-1]) + 1
        y0, y1 = int(row_on[0]), int(row_on[-1]) + 1
        frames = [f[y0:y1, x0:x1].copy() for f in frames]
    if len(frames) < 2:
        raise RuntimeError(f"Video {video_path} needs at least 2 readable frames for parallax depth.")

    hero_idx = len(frames) // 2
    ref_rgb = frames[hero_idx]
    baseline_step = max(1, len(frames) // 4)
    pair_idx = min(len(frames) - 1, hero_idx + baseline_step)
    if pair_idx == hero_idx:
        pair_idx = max(0, hero_idx - baseline_step)
    pair_rgb = frames[pair_idx]

    # Forward partners only: parallax sign flips with time direction, so mixing earlier and
    # later partners cancels depth. The original single partner was also forward.
    partner_offsets = sorted({max(1, len(frames) // 16), max(1, len(frames) // 8),
                              max(1, len(frames) // 6), max(1, len(frames) // 4)})
    partners = [hero_idx + off for off in partner_offsets if 0 <= hero_idx + off < len(frames)]
    depth_sum = np.zeros(ref_rgb.shape[:2], dtype=np.float64)
    w_sum = np.zeros(ref_rgb.shape[:2], dtype=np.float64)
    conf_acc = []
    for pi in partners:
        d_k, c_k = compute_video_parallax_depth(ref_rgb, frames[pi], cfg)
        lo, hi = np.percentile(d_k, 2.0), np.percentile(d_k, 98.0)
        d_n = np.clip((d_k - lo) / max(hi - lo, 1e-6), 0.0, 1.0)
        w = np.maximum(c_k.astype(np.float64), 1e-3)
        depth_sum += w * d_n
        w_sum += w
        conf_acc.append(c_k)
    if partners:
        depth_p = (depth_sum / np.maximum(w_sum, 1e-9)).astype(np.float32)
        conf_p = np.mean(np.stack(conf_acc), axis=0).astype(np.float32)
    else:
        depth_p, conf_p = compute_video_parallax_depth(ref_rgb, pair_rgb, cfg)
    _, luma_srgb = compute_linear_luminance(ref_rgb, cfg)
    fg_mask = (
        compute_adaptive_fg_mask(luma_srgb, cfg["obsidian_floor"], use_grabcut=use_grabcut, rgb=ref_rgb)
        if (cfg["cull_dark_bg"] if cull_bg is None else cull_bg)
        else np.ones(luma_srgb.shape, dtype=bool)
    )
    # Blend real video parallax (0.72) with silhouette volume + shading (0.28) for solid interior fill
    depth_sfs, _ = refine_and_compose_depth(ref_rgb, cfg, scene_type=scene_type, fg_mask=fg_mask)
    depth = np.clip(0.72 * depth_p + 0.28 * depth_sfs, 0.0, 1.0).astype(np.float32)

    normals, tx, ty = compute_normal_and_tangent_basis(depth, tau_jump=cfg["tau_jump"])
    val = validate_reconstruction(depth, normals, cfg)

    stem = video_path.stem
    p16, p8, pn, pc = export_maps(depth, normals, conf_p, out_dir, stem)
    xyz, nrms, colors, quats, scales, alphas, vfe_stats = sample_point_cloud(
        ref_rgb, depth, normals, tx, ty, cfg, cull_bg=cull_bg, use_grabcut=use_grabcut, confidence=conf_p, fg_mask=fg_mask
    )
    ply_path = export_ply(xyz, colors, out_dir / f"{stem}_video_cloud.ply", normals=nrms)
    splat_path = export_splat(xyz, colors, quats, out_dir / f"{stem}_video_cloud.splat", scales=scales, alphas=alphas)
    obj_path = export_obj_mesh(depth, normals, fg_mask, out_dir / f"{stem}_video_mesh.obj")

    print(f"[TM Video Parallax v4.0] Processed {len(frames)} keyframes -> {len(xyz):,} splats:")
    print(f"  - Validation   : spike_ratio={val['spike_ratio']:.4f}, front_normals={val['front_normal_ratio']:.4f}, detail_budget={vfe_stats['mean_budget']:.3f}")
    print(f"  - 16-bit Depth : {p16}")
    print(f"  - Normal Map   : {pn}")
    print(f"  -  ASCII .PLY  : {ply_path}")
    print(f"  - Binary .SPLAT: {splat_path}")
    print(f"  - 3D .OBJ Mesh : {obj_path}")



def _build_native_intrinsics(w: int, h: int, focal_mult: float = 1.15) -> np.ndarray:
    f_px = focal_mult * float(max(w, h))
    return np.array([[f_px, 0.0, w * 0.5], [0.0, f_px, h * 0.5], [0.0, 0.0, 1.0]], dtype=np.float64)


def _analyze_view_native(
    rgb: np.ndarray,
    cfg: dict,
    cull_bg: bool | None = None,
    use_grabcut: bool = False,
) -> dict:
    """Analyze a single photograph at its native resolution: foreground mask, eroded core mask, intrinsics, SIFT."""
    h, w = rgb.shape[:2]
    K = _build_native_intrinsics(w, h)
    K_inv = np.linalg.inv(K)
    _, luma_srgb = compute_linear_luminance(rgb, cfg)
    use_cull = cfg["cull_dark_bg"] if cull_bg is None else cull_bg
    fg_mask = (
        compute_adaptive_fg_mask(luma_srgb, cfg["obsidian_floor"], use_grabcut=use_grabcut, rgb=rgb)
        if use_cull
        else np.ones((h, w), dtype=bool)
    )
    # 2px inward erosion for TSDF depth integration so background boundary pixels never bleed onto edges
    fg_core = cv2.erode(fg_mask.astype(np.uint8), np.ones((5, 5), np.uint8), iterations=1) > 0
    if int(fg_core.sum()) < 200:
        fg_core = fg_mask

    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    sift = cv2.SIFT_create(nfeatures=5000, contrastThreshold=0.02)
    kp, des = sift.detectAndCompute(gray, fg_mask.astype(np.uint8) * 255)
    return {
        "rgb": rgb,
        "gray": gray,
        "h": h,
        "w": w,
        "K": K,
        "K_inv": K_inv,
        "fg_mask": fg_mask,
        "fg_core": fg_core,
        "kp": kp,
        "des": des,
    }


def _match_sift_views(v_i: dict, v_j: dict):
    kpi, desi = v_i["kp"], v_i["des"]
    kpj, desj = v_j["kp"], v_j["des"]
    if desi is None or desj is None or len(kpi) < 12 or len(kpj) < 12:
        return None
    bf = cv2.BFMatcher(cv2.NORM_L2)
    raw = bf.knnMatch(desi, desj, k=2)
    good = [m for pair in raw if len(pair) == 2 for m, n in [pair] if m.distance < 0.78 * n.distance]
    if len(good) < 12:
        return None
    pi = np.float64([kpi[m.queryIdx].pt for m in good])
    pj = np.float64([kpj[m.trainIdx].pt for m in good])
    return good, pi, pj


def _solve_view_pnp(view_j: dict, ref_view: dict, X_anchor: np.ndarray, uv_anchor: np.ndarray, z_med: float) -> tuple[np.ndarray, np.ndarray, float] | None:
    """Solve calibrated 2D-3D camera pose (R_j, t_j) using native intrinsics K_j + LM refinement."""
    res = _match_sift_views(ref_view, view_j)
    if res is None:
        return None
    _, q0, qj = res
    dists = np.linalg.norm(q0[:, None, :] - uv_anchor[None, :, :], axis=-1)
    nn_idx = np.argmin(dists, axis=1)
    nn_dist = dists[np.arange(len(q0)), nn_idx]
    use_anchor = nn_dist < 60.0
    K0_inv = ref_view["K_inv"]
    Kj = view_j["K"]

    if int(use_anchor.sum()) < 8:
        obj_3d = (K0_inv @ np.hstack([q0, np.ones((len(q0), 1))]).T).T * z_med
        img_2d = qj
    else:
        top3 = np.argsort(dists[use_anchor], axis=1)[:, :min(3, len(X_anchor))]
        w3 = 1.0 / np.maximum(np.take_along_axis(dists[use_anchor], top3, axis=1), 1.0)
        z_interp = np.sum(w3 * X_anchor[top3, 2], axis=1) / np.sum(w3, axis=1)
        q0_u = q0[use_anchor]
        obj_3d = (K0_inv @ np.hstack([q0_u, np.ones((len(q0_u), 1))]).T).T * z_interp[:, None]
        img_2d = qj[use_anchor]

    ok, rvec, tvec, inl = cv2.solvePnPRansac(obj_3d, img_2d, Kj, None, iterationsCount=400, reprojectionError=3.5, confidence=0.99)
    if not ok or inl is None or len(inl) < 8:
        return None
    rvec, tvec = cv2.solvePnPRefineLM(obj_3d[inl.ravel()], img_2d[inl.ravel()], Kj, None, rvec, tvec)
    Rj, _ = cv2.Rodrigues(rvec)
    proj, _ = cv2.projectPoints(obj_3d[inl.ravel()], rvec, tvec, Kj, None)
    err = float(np.median(np.linalg.norm(proj.reshape(-1, 2) - img_2d[inl.ravel()], axis=1)))
    return Rj, tvec, round(err, 2)


def _solve_view_pnp_from_landmarks(
    view_j: dict,
    ref_views: list[tuple[int, dict, np.ndarray, np.ndarray]],
    K0_inv_fallback: np.ndarray,
    z_med: float,
    max_reproj_px: float = 2.5,
) -> tuple[np.ndarray, np.ndarray, float, int] | None:
    """Try registering view_j against any already-registered view r using its observed 3D landmarks."""
    Kj = view_j["K"]
    best_res = None
    for r_idx, vr, X_r, uv_r in ref_views:
        res = _match_sift_views(vr, view_j)
        if res is None:
            continue
        _, qr, qj = res
        dists = np.linalg.norm(qr[:, None, :] - uv_r[None, :, :], axis=-1)
        nn_idx = np.argmin(dists, axis=1)
        nn_dist = dists[np.arange(len(qr)), nn_idx]
        use_lm = nn_dist < 22.0
        if int(use_lm.sum()) < 8:
            use_lm = nn_dist < 36.0
        if int(use_lm.sum()) < 8:
            continue
        k_top = min(2, len(X_r))
        top_k = np.argsort(dists[use_lm], axis=1)[:, :k_top]
        d_k = np.take_along_axis(dists[use_lm], top_k, axis=1)
        w_k = 1.0 / np.maximum(d_k * d_k, 0.25)
        X_top = X_r[top_k]  # (M, k, 3)
        obj_3d = np.sum(w_k[:, :, None] * X_top, axis=1) / np.sum(w_k, axis=1, keepdims=True)
        img_2d = qj[use_lm]

        ok, rvec, tvec, inl = cv2.solvePnPRansac(
            obj_3d, img_2d, Kj, None, iterationsCount=450, reprojectionError=max(3.5, max_reproj_px * 1.4), confidence=0.99
        )
        if not ok or inl is None or len(inl) < 8:
            continue
        rvec, tvec = cv2.solvePnPRefineLM(obj_3d[inl.ravel()], img_2d[inl.ravel()], Kj, None, rvec, tvec)
        Rj, _ = cv2.Rodrigues(rvec)
        proj, _ = cv2.projectPoints(obj_3d[inl.ravel()], rvec, tvec, Kj, None)
        err = float(np.median(np.linalg.norm(proj.reshape(-1, 2) - img_2d[inl.ravel()], axis=1)))
        if best_res is None or err < best_res[2]:
            best_res = (Rj, tvec, round(err, 2), r_idx)
    return best_res


def _estimate_calibrated_poses(views_data: list[dict], kb=None) -> dict | None:
    """Chained native-intrinsics SfM: anchor pair + iterative PnP-LM registration + incremental triangulation."""
    if len(views_data) < 2:
        return None
    lowe_ratio = float(kb.get_gate("S2_CORRESPONDENCE_AND_EPIPOLAR", "lowe_ratio", 0.78)) if kb else 0.78
    min_inl = int(kb.get_gate("S2_CORRESPONDENCE_AND_EPIPOLAR", "min_inliers", 12)) if kb else 12
    max_ang = float(kb.get_gate("S2_CORRESPONDENCE_AND_EPIPOLAR", "max_pair_angle_deg", 75.0)) if kb else 75.0
    max_reproj = float(kb.get_gate("S3_TRIANGULATION_AND_BUNDLE", "max_reproj_error_px", 2.5)) if kb else 2.5
    min_lm = int(kb.get_gate("S3_TRIANGULATION_AND_BUNDLE", "min_landmarks", 12)) if kb else 12

    v0 = views_data[0]
    K0, K0_inv = v0["K"], v0["K_inv"]
    best_j, best_score, best_data = -1, -1.0, None

    for j in range(1, len(views_data)):
        vj = views_data[j]
        res = _match_sift_views(v0, vj)
        if res is None:
            continue
        good, p0, pj = res
        n0 = (K0_inv @ np.hstack([p0, np.ones((len(p0), 1))]).T).T[:, :2]
        nj = (vj["K_inv"] @ np.hstack([pj, np.ones((len(pj), 1))]).T).T[:, :2]
        thresh_norm = 1.5 / float(max(K0[0, 0], vj["K"][0, 0]))
        E, mask_e = cv2.findEssentialMat(n0, nj, focal=1.0, pp=(0.0, 0.0), method=cv2.RANSAC, prob=0.999, threshold=thresh_norm)
        if E is None:
            continue
        n_p, R, t, mask_p = cv2.recoverPose(E, n0, nj, focal=1.0, pp=(0.0, 0.0), mask=mask_e)
        ang = float(np.degrees(np.arccos(np.clip((np.trace(R) - 1.0) * 0.5, -1.0, 1.0))))
        in_p = mask_p.ravel().astype(bool)
        if ang > max_ang or n_p < min_inl or not np.any(in_p):
            continue
        P0 = K0 @ np.hstack([np.eye(3), np.zeros((3, 1))])
        Pj = vj["K"] @ np.hstack([R, t])
        X4 = cv2.triangulatePoints(P0, Pj, p0[in_p].T, pj[in_p].T)
        w_h = np.where(np.abs(X4[3:]) < 1e-8, 1e-8, X4[3:])
        X_c = (X4[:3] / w_h).T
        pos_frac = float(np.mean((X_c[:, 2] > 0.2) & (X_c[:, 2] < 100.0)))
        score = n_p * min(max(ang, 1.0) / 5.0, 2.5) * pos_frac
        if pos_frac > 0.5 and score > best_score:
            best_score = score
            best_j = j
            best_data = (p0, pj, R, t, mask_p, X_c)

    if best_j == -1:
        return None

    p0, pj, R1, t1, mask_p, X_c = best_data
    in_p = mask_p.ravel().astype(bool)
    valid_z = (X_c[:, 2] > 0.2) & (X_c[:, 2] < 100.0)
    X_anchor = X_c[valid_z]
    uv0_anchor = p0[in_p][valid_z]
    uvj_anchor = pj[in_p][valid_z]
    if len(X_anchor) < min_lm:
        return None
    z_med = float(np.median(X_anchor[:, 2]))

    poses = {0: (np.eye(3, dtype=np.float64), np.zeros((3, 1), dtype=np.float64)), best_j: (R1, t1)}
    reproj_stats = {}
    Pj_best = views_data[best_j]["K"] @ np.hstack([R1, t1])
    proj1 = (Pj_best @ np.hstack([X_anchor, np.ones((len(X_anchor), 1))]).T).T
    uv1_p = proj1[:, :2] / np.where(np.abs(proj1[:, 2:3]) < 1e-6, 1e-6, proj1[:, 2:3])
    reproj_stats[best_j] = round(float(np.median(np.linalg.norm(uv1_p - uvj_anchor, axis=1))), 2)

    # Track observed (X_3d, uv_2d) per registered view so wider angles can chain through intermediate views
    reg_obs = {
        0: (X_anchor.copy(), uv0_anchor.copy()),
        best_j: (X_anchor.copy(), uvj_anchor.copy()),
    }
    all_landmarks = [X_anchor]

    # Iterative chained registration passes (up to 3 hops)
    for _pass in range(3):
        progressed = False
        ref_list = [(r_i, views_data[r_i], reg_obs[r_i][0], reg_obs[r_i][1]) for r_i in poses]
        for j in range(1, len(views_data)):
            if j in poses:
                continue
            solved = _solve_view_pnp_from_landmarks(views_data[j], ref_list, K0_inv, z_med, max_reproj_px=max_reproj)
            if solved is None:
                continue
            Rj, tvec, err, parent_r = solved
            if err > max_reproj:
                continue
            poses[j] = (Rj, tvec)
            reproj_stats[j] = err
            progressed = True

            # Triangulate new 3D landmarks between parent_r and newly registered view j
            vr = views_data[parent_r]
            vj = views_data[j]
            Rr, tr = poses[parent_r]
            m_res = _match_sift_views(vr, vj)
            if m_res is not None:
                _, pr_m, pj_m = m_res
                Pr = vr["K"] @ np.hstack([Rr, tr])
                Pj_m = vj["K"] @ np.hstack([Rj, tvec])
                X4_n = cv2.triangulatePoints(Pr, Pj_m, pr_m.T, pj_m.T)
                wh_n = np.where(np.abs(X4_n[3:]) < 1e-8, 1e-8, X4_n[3:])
                Xn = (X4_n[:3] / wh_n).T
                # Keep points with positive depth in both cameras and low reprojection error
                z_r = (Rr @ Xn.T + tr)[2]
                z_j = (Rj @ Xn.T + tvec)[2]
                proj_j = (Pj_m @ np.hstack([Xn, np.ones((len(Xn), 1))]).T).T
                uv_j_p = proj_j[:, :2] / np.where(np.abs(proj_j[:, 2:3]) < 1e-6, 1e-6, proj_j[:, 2:3])
                rep_j = np.linalg.norm(uv_j_p - pj_m, axis=1)
                good_n = (z_r > 0.15) & (z_j > 0.15) & (z_r < 100.0) & (rep_j <= max_reproj * 1.5)
                if int(good_n.sum()) >= 6:
                    reg_obs[j] = (Xn[good_n], pj_m[good_n])
                    # Also enrich parent_r observations so subsequent views (e.g. top-down) get dense coverage
                    pr_old_X, pr_old_uv = reg_obs[parent_r]
                    reg_obs[parent_r] = (np.vstack([pr_old_X, Xn[good_n]]), np.vstack([pr_old_uv, pr_m[good_n]]))
                    all_landmarks.append(Xn[good_n])
            if j not in reg_obs:
                # Project existing X_anchor into view j as fallback observations
                Pj_m = vj["K"] @ np.hstack([Rj, tvec])
                pj_a = (Pj_m @ np.hstack([X_anchor, np.ones((len(X_anchor), 1))]).T).T
                pz_a = pj_a[:, 2]
                uv_a = pj_a[:, :2] / np.where(np.abs(pz_a[:, None]) < 1e-6, 1e-6, pz_a[:, None])
                in_b = (pz_a > 0.15) & (uv_a[:, 0] >= 0) & (uv_a[:, 0] < vj["w"]) & (uv_a[:, 1] >= 0) & (uv_a[:, 1] < vj["h"])
                if np.any(in_b):
                    reg_obs[j] = (X_anchor[in_b], uv_a[in_b])
        if not progressed:
            break

    valid_views = [0] + [j for j in poses if j != 0 and reproj_stats.get(j, 99.0) <= max_reproj]
    if len(valid_views) < 2:
        valid_views = [0, best_j]

    X_all = np.vstack(all_landmarks) if all_landmarks else X_anchor
    return {
        "poses": poses,
        "valid_views": valid_views,
        "reproj_stats": reproj_stats,
        "X_anchor": X_all,
        "uv_anchor": uv0_anchor,
        "reg_obs": reg_obs,
        "z_med": z_med,
    }

def _compute_view_mvs_depth(
    target_idx: int,
    views_data: list[dict],
    poses: dict,
    neighbor_indices: list[int],
    z_min_world: float,
    z_max_world: float,
    X_anchor: np.ndarray,
    cfg: dict,
    scene_type: str = "studio_object",
    bilateral_strength: float = 1.4,
) -> tuple[np.ndarray, np.ndarray]:
    """Compute metric depth Z_i(u,v) and confidence for view target_idx via Plane-Sweep MVS in its own frame."""
    vt = views_data[target_idx]
    ht, wt = vt["h"], vt["w"]
    Kt = vt["K"]
    Rt, tt = poses[target_idx]

    # Estimate depth range in target camera coordinates from X_anchor
    Xa_t = (Rt @ X_anchor.T + tt).T
    pos_a = Xa_t[:, 2] > 0.1
    if np.any(pos_a):
        z_lo = float(np.percentile(Xa_t[pos_a, 2], 3)) * 0.80
        z_hi = float(np.percentile(Xa_t[pos_a, 2], 97)) * 1.20
    else:
        z_lo, z_hi = z_min_world, z_max_world
    z_lo = max(0.15, z_lo)
    z_hi = max(z_lo + 0.25, z_hi)

    n_planes = 64
    z_planes = np.linspace(z_lo, z_hi, n_planes, dtype=np.float32)

    mw = 768
    mh = max(224, int(round(mw * ht / float(wt))))
    sx_t, sy_t = mw / float(wt), mh / float(ht)
    Km_t = np.array([[Kt[0, 0] * sx_t, 0.0, Kt[0, 2] * sx_t], [0.0, Kt[1, 1] * sy_t, Kt[1, 2] * sy_t], [0.0, 0.0, 1.0]], dtype=np.float32)
    Km_t_inv = np.linalg.inv(Km_t)

    ref_m = cv2.resize(vt["rgb"], (mw, mh), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
    ref_hp = ref_m - cv2.boxFilter(ref_m, -1, (9, 9))
    ref_g = cv2.cvtColor((ref_m * 255.0).astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32) / 255.0
    ref_gx = cv2.Sobel(ref_g, cv2.CV_32F, 1, 0, ksize=3)
    ref_gy = cv2.Sobel(ref_g, cv2.CV_32F, 0, 1, ksize=3)

    ys_g, xs_g = np.mgrid[0:mh, 0:mw].astype(np.float32)
    rays_t = (Km_t_inv @ np.stack([xs_g, ys_g, np.ones_like(xs_g)], axis=0).reshape(3, -1))  # (3, N)

    # Transform rays from target camera into world: X_w = R_t^T (X_t - t_t)
    Rt_inv = Rt.T.astype(np.float32)
    tt_f = tt.astype(np.float32)

    cost_vol = np.zeros((n_planes, mh, mw), dtype=np.float32)
    used_n = 0
    for j in neighbor_indices:
        if j == target_idx or j not in poses:
            continue
        vj = views_data[j]
        Rj, tj = poses[j]
        # Relative transform from target cam -> view j cam: X_j = R_rel @ X_t + t_rel
        R_rel = (Rj @ Rt_inv).astype(np.float32)
        t_rel = (tj.astype(np.float32) - R_rel @ tt_f)
        Kj_m = vj["K"].astype(np.float32)
        Pj_rel = Kj_m @ np.hstack([R_rel, t_rel])

        other_m = cv2.resize(vj["rgb"], (mw, mh), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
        other_hp = other_m - cv2.boxFilter(other_m, -1, (9, 9))
        other_g = cv2.cvtColor((other_m * 255.0).astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32) / 255.0
        other_gx = cv2.Sobel(other_g, cv2.CV_32F, 1, 0, ksize=3)
        other_gy = cv2.Sobel(other_g, cv2.CV_32F, 0, 1, ksize=3)
        other_feat = np.dstack([other_hp, other_gx[..., None], other_gy[..., None]])
        sx_j, sy_j = mw / float(vj["w"]), mh / float(vj["h"])
        Km_j = np.array([[Kj_m[0, 0] * sx_j, 0.0, Kj_m[0, 2] * sx_j], [0.0, Kj_m[1, 1] * sy_j, Kj_m[1, 2] * sy_j], [0.0, 0.0, 1.0]], dtype=np.float32)
        Pj_rel = Km_j @ np.hstack([R_rel, t_rel])
        for k_idx, z_val in enumerate(z_planes):
            Xt = rays_t * z_val
            proj = Pj_rel[:, :3] @ Xt + Pj_rel[:, 3:4]
            pz = np.where(np.abs(proj[2]) < 1e-4, 1e-4, proj[2])
            map_x = (proj[0] / pz).reshape(mh, mw).astype(np.float32)
            map_y = (proj[1] / pz).reshape(mh, mw).astype(np.float32)
            warped = cv2.remap(other_feat, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            diff_hp = np.mean(np.abs(ref_hp - warped[..., :3]), axis=-1)
            diff_gr = 0.5 * (np.abs(ref_gx - warped[..., 3]) + np.abs(ref_gy - warped[..., 4]))
            diff = 0.55 * diff_hp + 0.45 * diff_gr
            cost_vol[k_idx] += cv2.boxFilter(diff, -1, (7, 7))
        used_n += 1

    if used_n == 0:
        d_sfs, c_sfs = refine_and_compose_depth(vt["rgb"], cfg, scene_type=scene_type, bilateral_strength=bilateral_strength, fg_mask=vt["fg_mask"])
        z_fb = z_lo + (1.0 - d_sfs) * (z_hi - z_lo)
        return z_fb.astype(np.float32), c_sfs.astype(np.float32)

    cost_vol /= float(used_n)
    cv_sm = cost_vol.copy()
    cv_sm[1:-1] = 0.25 * cost_vol[:-2] + 0.5 * cost_vol[1:-1] + 0.25 * cost_vol[2:]
    best_idx = np.argmin(cv_sm, axis=0)
    idx_m = np.clip(best_idx - 1, 0, n_planes - 1)
    idx_p = np.clip(best_idx + 1, 0, n_planes - 1)
    c0 = np.take_along_axis(cv_sm, best_idx[None], axis=0)[0]
    cm = np.take_along_axis(cv_sm, idx_m[None], axis=0)[0]
    cp = np.take_along_axis(cv_sm, idx_p[None], axis=0)[0]
    denom = np.maximum(2.0 * (cm - 2.0 * c0 + cp), 1e-5)
    delta = np.clip((cm - cp) / denom, -0.5, 0.5)
    dz = (z_hi - z_lo) / max(1, n_planes - 1)
    z_mvs = (z_planes[best_idx] + delta * dz).astype(np.float32)
    z_mvs = cv2.medianBlur(z_mvs, 5)

    c_sorted = np.partition(cv_sm, 2, axis=0)
    conf_mvs = np.clip((c_sorted[2] - c_sorted[0]) / np.maximum(c_sorted[0], 1e-4), 0.0, 1.0)

    z_full = cv2.resize(z_mvs, (wt, ht), interpolation=cv2.INTER_LINEAR).astype(np.float32)
    conf_full = cv2.resize(conf_mvs, (wt, ht), interpolation=cv2.INTER_LINEAR).astype(np.float32)

    # Regularize low-confidence interior regions while preserving metric Z scale
    d_sfs, _ = refine_and_compose_depth(vt["rgb"], cfg, scene_type=scene_type, bilateral_strength=max(1.4, bilateral_strength), fg_mask=vt["fg_mask"])
    z_sfs_metric = z_lo + (1.0 - d_sfs) * (z_hi - z_lo)
    # Match median metric depth of SfS prior to high-confidence MVS observations inside foreground
    fg_hi = vt["fg_core"] & (conf_full > 0.25)
    if int(fg_hi.sum()) > 50:
        shift = float(np.median(z_full[fg_hi]) - np.median(z_sfs_metric[fg_hi]))
        z_sfs_metric = np.clip(z_sfs_metric + shift, z_lo, z_hi)
    w_mvs = np.clip((conf_full - 0.10) * 1.45, 0.0, 0.85)
    z_fused = (w_mvs * z_full + (1.0 - w_mvs) * z_sfs_metric).astype(np.float32)
    guide_gray = vt["gray"].astype(np.float32) / 255.0
    z_guided = guided_filter(guide_gray, z_fused, radius=12, eps=1e-4)
    z_fused[vt["fg_core"]] = cv2.bilateralFilter(z_guided, d=9, sigmaColor=0.045 * (z_hi - z_lo), sigmaSpace=7.0)[vt["fg_core"]]
    return z_fused, np.clip(0.35 + 0.65 * conf_full, 0.25, 0.98).astype(np.float32)


class TSDFVolume:
    """Shared-world Truncated Signed Distance Function (TSDF) volume for deterministic multi-view fusion."""

    def __init__(self, bbox_min: np.ndarray, bbox_max: np.ndarray, max_dim: int = 240):
        span = np.maximum(bbox_max - bbox_min, 1e-3)
        max_s = float(np.max(span))
        self.voxel_size = max_s / float(max_dim)
        dims = np.clip(np.ceil(span / self.voxel_size).astype(np.int32), 48, max_dim)
        self.nx, self.ny, self.nz = int(dims[0]), int(dims[1]), int(dims[2])
        self.bbox_min = bbox_min.astype(np.float32)
        self.trunc = float(2.4 * self.voxel_size)

        self.tsdf = np.ones((self.nx, self.ny, self.nz), dtype=np.float32)
        self.weight = np.zeros((self.nx, self.ny, self.nz), dtype=np.float32)
        self.w_rgb = np.zeros((self.nx, self.ny, self.nz), dtype=np.float32)
        self.rgb = np.zeros((self.nx, self.ny, self.nz, 3), dtype=np.float32)

        xs = self.bbox_min[0] + (np.arange(self.nx, dtype=np.float32) + 0.5) * self.voxel_size
        ys = self.bbox_min[1] + (np.arange(self.ny, dtype=np.float32) + 0.5) * self.voxel_size
        zs = self.bbox_min[2] + (np.arange(self.nz, dtype=np.float32) + 0.5) * self.voxel_size
        gx, gy, gz = np.meshgrid(xs, ys, zs, indexing="ij")
        self.pts_w = np.stack([gx.ravel(), gy.ravel(), gz.ravel()], axis=0)  # (3, V)

    def integrate_view(
        self,
        rgb_u8: np.ndarray,
        depth_m: np.ndarray,
        conf: np.ndarray,
        fg_mask: np.ndarray,
        fg_core: np.ndarray,
        K: np.ndarray,
        R: np.ndarray,
        t: np.ndarray,
    ) -> None:
        h, w = depth_m.shape
        P = (K @ np.hstack([R, t])).astype(np.float32)
        # Camera space depth & pixel projection for all voxels
        R_f = R.astype(np.float32)
        t_f = t.astype(np.float32)
        Xc = R_f @ self.pts_w + t_f
        pz = Xc[2]
        front = pz > 0.1

        proj = P[:, :3] @ self.pts_w + P[:, 3:4]
        pz_s = np.where(np.abs(proj[2]) < 1e-6, 1e-6, proj[2])
        u = np.round(proj[0] / pz_s).astype(np.int32)
        v = np.round(proj[1] / pz_s).astype(np.int32)

        in_img = front & (u >= 0) & (u < w) & (v >= 0) & (v < h)
        idx = np.where(in_img)[0]
        if len(idx) == 0:
            return
        ui = u[idx]
        vi = v[idx]

        # Space carving: voxels projecting onto clear background get carved toward +1.0
        is_bg = ~fg_mask[vi, ui]
        bg_idx = idx[is_bg]
        if len(bg_idx) > 0:
            tsdf_flat = self.tsdf.ravel()
            w_flat = self.weight.ravel()
            w_old = w_flat[bg_idx]
            w_carve = np.float32(0.28)
            w_new = w_old + w_carve
            tsdf_flat[bg_idx] = (w_old * tsdf_flat[bg_idx] + w_carve * 1.0) / w_new
            w_flat[bg_idx] = np.minimum(w_new, 64.0)

        # Foreground surface integration
        is_fg = fg_core[vi, ui]
        fg_idx = idx[is_fg]
        if len(fg_idx) == 0:
            return
        uf = u[fg_idx]
        vf = v[fg_idx]
        z_obs = depth_m[vf, uf]
        sdf = z_obs - pz[fg_idx]

        # Valid band: either in front of surface (free-space carving) or within [-trunc, +trunc]
        keep = sdf >= -self.trunc
        if not np.any(keep):
            return
        k_idx = fg_idx[keep]
        uf = uf[keep]
        vf = vf[keep]
        sdf_k = sdf[keep]

        sdf_norm = np.clip(sdf_k / self.trunc, -1.0, 1.0)
        in_band = np.abs(sdf_k) <= (1.85 * self.voxel_size)
        w_obs = np.where(in_band, 0.35 + 0.65 * conf[vf, uf], 0.12).astype(np.float32)

        tsdf_flat = self.tsdf.ravel()
        w_flat = self.weight.ravel()
        rgb_flat = self.rgb.reshape(-1, 3)

        w_old = w_flat[k_idx]
        w_sum = w_old + w_obs
        tsdf_flat[k_idx] = (w_old * tsdf_flat[k_idx] + w_obs * sdf_norm) / w_sum

        # Blend RGB with dedicated W_rgb(v) near the surface band so free-space carving never dilutes color weights
        band_idx = k_idx[in_band]
        if len(band_idx) > 0:
            w_rgb_flat = self.w_rgb.ravel()
            ub, vb = uf[in_band], vf[in_band]
            wb_old = w_rgb_flat[band_idx][:, None]
            wb_obs = w_obs[in_band][:, None]
            rgb_obs = rgb_u8[vb, ub].astype(np.float32)
            rgb_flat[band_idx] = (wb_old * rgb_flat[band_idx] + wb_obs * rgb_obs) / (wb_old + wb_obs)
            w_rgb_flat[band_idx] = np.minimum(w_rgb_flat[band_idx] + w_obs[in_band], 64.0)

        w_flat[k_idx] = np.minimum(w_sum, 64.0)

    def _compute_gradients(self) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        gx = np.zeros_like(self.tsdf)
        gy = np.zeros_like(self.tsdf)
        gz = np.zeros_like(self.tsdf)
        gx[1:-1] = (self.tsdf[2:] - self.tsdf[:-2]) * 0.5
        gy[:, 1:-1] = (self.tsdf[:, 2:] - self.tsdf[:, :-2]) * 0.5
        gz[:, :, 1:-1] = (self.tsdf[:, :, 2:] - self.tsdf[:, :, :-2]) * 0.5
        return gx, gy, gz

    def extract_surface(self, max_points: int = 300000, min_weight: float = 0.35) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """Extract unified zero-crossing surface, analytic normals, colors, quaternions, scales, alphas."""
        f = self.tsdf
        w = self.weight
        gx, gy, gz = self._compute_gradients()

        pts_list, nrm_list, col_list = [], [], []
        for axis in range(3):
            sl_a = [slice(None)] * 3
            sl_b = [slice(None)] * 3
            sl_a[axis] = slice(0, -1)
            sl_b[axis] = slice(1, None)
            fa, fb = f[tuple(sl_a)], f[tuple(sl_b)]
            wa, wb = w[tuple(sl_a)], w[tuple(sl_b)]
            cross = ((fa <= 0.0) & (fb > 0.0)) | ((fa > 0.0) & (fb <= 0.0))
            cross &= (np.minimum(wa, wb) >= min_weight) & (np.maximum(fa, fb) < 0.999)
            ix, iy, iz = np.where(cross)
            if len(ix) == 0:
                continue
            va = fa[ix, iy, iz]
            vb = fb[ix, iy, iz]
            alpha = np.abs(va) / np.maximum(np.abs(va) + np.abs(vb), 1e-6)

            ix2, iy2, iz2 = ix.copy(), iy.copy(), iz.copy()
            if axis == 0:
                ix2 += 1
            elif axis == 1:
                iy2 += 1
            else:
                iz2 += 1

            p_a = np.stack([
                self.bbox_min[0] + (ix + 0.5) * self.voxel_size,
                self.bbox_min[1] + (iy + 0.5) * self.voxel_size,
                self.bbox_min[2] + (iz + 0.5) * self.voxel_size,
            ], axis=-1)
            p_b = np.stack([
                self.bbox_min[0] + (ix2 + 0.5) * self.voxel_size,
                self.bbox_min[1] + (iy2 + 0.5) * self.voxel_size,
                self.bbox_min[2] + (iz2 + 0.5) * self.voxel_size,
            ], axis=-1)
            p_v = p_a + alpha[:, None] * (p_b - p_a)

            # Outward normal = -grad(TSDF)
            na = -np.stack([gx[ix, iy, iz], gy[ix, iy, iz], gz[ix, iy, iz]], axis=-1)
            nb = -np.stack([gx[ix2, iy2, iz2], gy[ix2, iy2, iz2], gz[ix2, iy2, iz2]], axis=-1)
            nv = na + alpha[:, None] * (nb - na)
            nl = np.maximum(np.linalg.norm(nv, axis=-1, keepdims=True), 1e-6)
            nv = nv / nl

            ca = self.rgb[ix, iy, iz]
            cb = self.rgb[ix2, iy2, iz2]
            cv_col = np.clip(np.round(ca + alpha[:, None] * (cb - ca)), 0, 255).astype(np.uint8)

            pts_list.append(p_v.astype(np.float32))
            nrm_list.append(nv.astype(np.float32))
            col_list.append(cv_col)

        if not pts_list:
            return (
                np.zeros((0, 3), dtype=np.float32),
                np.zeros((0, 3), dtype=np.float32),
                np.zeros((0, 3), dtype=np.uint8),
                np.zeros((0, 4), dtype=np.uint8),
                np.zeros((0, 3), dtype=np.float32),
                np.zeros((0,), dtype=np.uint8),
            )

        xyz = np.concatenate(pts_list, axis=0)
        nrms = np.concatenate(nrm_list, axis=0)
        colors = np.concatenate(col_list, axis=0)

        # Normalize to Studio WebGL2 viewer space: centered at 0, span ~2.2 units, +Z toward camera
        ctr = np.median(xyz, axis=0)
        span = max(1e-4, float(np.max(np.ptp(xyz, axis=0))))
        world_scale = 2.2 / span
        xyz = (xyz - ctr) * world_scale
        xyz[:, 2] = -xyz[:, 2]
        nrms[:, 2] = -nrms[:, 2]
        nrms /= np.maximum(np.linalg.norm(nrms, axis=-1, keepdims=True), 1e-6)

        v_pitch = self.voxel_size * world_scale

        # Build orthonormal tangent basis (tx, ty) from nrms
        up = np.zeros_like(nrms)
        up[:, 1] = 1.0
        alt = np.abs(nrms[:, 1]) > 0.9
        up[alt] = np.array([1.0, 0.0, 0.0], dtype=np.float32)
        tx = np.cross(up, nrms)
        tx /= np.maximum(np.linalg.norm(tx, axis=-1, keepdims=True), 1e-6)
        ty = np.cross(nrms, tx)
        ty /= np.maximum(np.linalg.norm(ty, axis=-1, keepdims=True), 1e-6)

        # Deterministically densify along surface tangent plane if target max_points > extracted vertices
        n_base = len(xyz)
        if max_points > n_base and n_base > 0:
            mult = min(12, max(1, int(np.ceil(max_points / float(n_base)))))
            if mult > 1:
                offsets = [
                    (0.0, 0.0), (0.34, 0.0), (-0.34, 0.0),
                    (0.0, 0.34), (0.0, -0.34), (0.24, 0.24),
                    (-0.24, 0.24), (0.24, -0.24), (-0.24, -0.24),
                    (0.45, 0.16), (-0.45, -0.16), (0.16, -0.45),
                ][:mult]
                xyz_d = [xyz + (ox * v_pitch) * tx + (oy * v_pitch) * ty for ox, oy in offsets]
                xyz = np.concatenate(xyz_d, axis=0)
                nrms = np.tile(nrms, (mult, 1))
                tx = np.tile(tx, (mult, 1))
                ty = np.tile(ty, (mult, 1))
                colors = np.tile(colors, (mult, 1))

        if len(xyz) > max_points:
            keep_idx = np.linspace(0, len(xyz) - 1, max_points, dtype=np.int32)
            xyz, nrms, tx, ty, colors = xyz[keep_idx], nrms[keep_idx], tx[keep_idx], ty[keep_idx], colors[keep_idx]

        quats = basis_to_quaternion_u8(tx, ty, nrms)
        density_ratio = max(1.0, float(n_base) / max(1.0, float(len(xyz))))
        s_t = float(v_pitch * 0.62 * np.sqrt(density_ratio))
        s_n = float(v_pitch * 0.22)
        scales = np.tile(np.array([[s_t, s_t, s_n]], dtype=np.float32), (len(xyz), 1))
        alphas = np.full((len(xyz),), 245, dtype=np.uint8)
        return xyz, nrms, colors, quats, scales, alphas


    def _trilinear_sample(self, vol: np.ndarray, pts_w: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """Vectorized trilinear interpolation inside the TSDF grid."""
        gcoords = (pts_w - self.bbox_min[None, :]) / self.voxel_size - 0.5
        gx_f, gy_f, gz_f = gcoords[:, 0], gcoords[:, 1], gcoords[:, 2]
        in_b = (
            (gx_f >= 1.0) & (gx_f < self.nx - 2.0)
            & (gy_f >= 1.0) & (gy_f < self.ny - 2.0)
            & (gz_f >= 1.0) & (gz_f < self.nz - 2.0)
        )
        out = np.zeros((len(pts_w),), dtype=np.float32)
        if not np.any(in_b):
            return out, in_b
        x = gx_f[in_b]; y = gy_f[in_b]; z = gz_f[in_b]
        x0 = np.floor(x).astype(np.int32); y0 = np.floor(y).astype(np.int32); z0 = np.floor(z).astype(np.int32)
        dx = x - x0; dy = y - y0; dz = z - z0
        x1 = x0 + 1; y1 = y0 + 1; z1 = z0 + 1
        c00 = vol[x0, y0, z0] * (1.0 - dx) + vol[x1, y0, z0] * dx
        c01 = vol[x0, y0, z1] * (1.0 - dx) + vol[x1, y0, z1] * dx
        c10 = vol[x0, y1, z0] * (1.0 - dx) + vol[x1, y1, z0] * dx
        c11 = vol[x0, y1, z1] * (1.0 - dx) + vol[x1, y1, z1] * dx
        c0 = c00 * (1.0 - dy) + c10 * dy
        c1 = c01 * (1.0 - dy) + c11 * dy
        out[in_b] = c0 * (1.0 - dz) + c1 * dz
        return out, in_b

    def extract_hd_surface_splats(
        self,
        views_data: list[dict],
        poses: dict,
        valid_views: list[int],
        z_maps: dict,
        conf_maps: dict,
        max_points: int = 550000,
    ) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """Project HD foreground pixels onto the trilinearly-interpolated TSDF=0 isosurface with fine deduplication."""
        gx, gy, gz = self._compute_gradients()
        f = self.tsdf
        w = self.weight

        all_xyz, all_nrm, all_col, all_score = [], [], [], []
        for idx in valid_views:
            vi = views_data[idx]
            Ri, ti = poses[idx]
            zi = z_maps[idx]
            ci = conf_maps[idx]
            fg_strict = cv2.erode(vi["fg_core"].astype(np.uint8), np.ones((5, 5), np.uint8), iterations=1) > 0
            ys, xs = np.where(fg_strict if int(fg_strict.sum()) > 500 else vi["fg_core"])
            if len(xs) == 0:
                continue

            # Back-project native HD pixels to world space
            zv = zi[ys, xs]
            pts_c = (vi["K_inv"].astype(np.float32) @ np.stack([xs.astype(np.float32), ys.astype(np.float32), np.ones(len(xs), dtype=np.float32)], axis=0)) * zv[None, :]
            pts_w = (Ri.T.astype(np.float32) @ (pts_c - ti.astype(np.float32))).T  # (N, 3)

            min_w_req = 0.55 if len(valid_views) >= 3 else 0.35
            fv, in_b = self._trilinear_sample(f, pts_w)
            wv, _ = self._trilinear_sample(w, pts_w)
            on_surf = in_b & (wv >= min_w_req) & (np.abs(fv) <= 0.85)
            if not np.any(on_surf):
                continue

            pts_w = pts_w[on_surf]
            ys_b, xs_b = ys[on_surf], xs[on_surf]

            # 2-iteration trilinear Newton snap onto exact TSDF=0 isosurface (eliminates voxel stair-stepping)
            for _step in range(2):
                fv_s, in_s = self._trilinear_sample(f, pts_w)
                ngx, _ = self._trilinear_sample(gx, pts_w)
                ngy, _ = self._trilinear_sample(gy, pts_w)
                ngz, _ = self._trilinear_sample(gz, pts_w)
                nv_s = -np.stack([ngx, ngy, ngz], axis=-1)
                nl_s = np.linalg.norm(nv_s, axis=-1, keepdims=True)
                ok_s = in_s & (nl_s[:, 0] > 1e-5)
                if not np.any(ok_s):
                    pts_w = np.zeros((0, 3), dtype=np.float32)
                    break
                pts_w = pts_w[ok_s]
                ys_b, xs_b = ys_b[ok_s], xs_b[ok_s]
                nv = nv_s[ok_s] / nl_s[ok_s]
                snap = np.clip(fv_s[ok_s] * self.trunc, -1.2 * self.voxel_size, 1.2 * self.voxel_size)[:, None]
                pts_w = pts_w + snap * nv

            if len(pts_w) == 0:
                continue

            # Final trilinear normal & weight verification
            fv_end, in_end = self._trilinear_sample(f, pts_w)
            wv_end, _ = self._trilinear_sample(w, pts_w)
            ngx, _ = self._trilinear_sample(gx, pts_w)
            ngy, _ = self._trilinear_sample(gy, pts_w)
            ngz, _ = self._trilinear_sample(gz, pts_w)
            nv = -np.stack([ngx, ngy, ngz], axis=-1)
            nl = np.linalg.norm(nv, axis=-1, keepdims=True)
            keep_end = in_end & (wv_end >= min_w_req) & (np.abs(fv_end) <= 0.45) & (nl[:, 0] > 1e-5)
            if not np.any(keep_end):
                continue

            pts_w = pts_w[keep_end]
            nv = nv[keep_end] / nl[keep_end]
            ys_b, xs_b = ys_b[keep_end], xs_b[keep_end]

            # Score by confidence * view-facing cosine so front-on sharp observations win over grazing views
            Ci_pos = (-Ri.T @ ti).astype(np.float32).ravel()
            view_dir = Ci_pos[None, :] - pts_w
            view_dir /= np.maximum(np.linalg.norm(view_dir, axis=-1, keepdims=True), 1e-6)
            facing = np.clip(np.sum(nv * view_dir, axis=-1), 0.1, 1.0)
            score = ci[ys_b, xs_b] * facing

            all_xyz.append(pts_w.astype(np.float32))
            all_nrm.append(nv.astype(np.float32))
            all_col.append(vi["rgb"][ys_b, xs_b])
            all_score.append(score.astype(np.float32))

        if not all_xyz:
            return self.extract_surface(max_points=max_points)

        xyz = np.concatenate(all_xyz, axis=0)
        nrms = np.concatenate(all_nrm, axis=0)
        colors = np.concatenate(all_col, axis=0)
        scores = np.concatenate(all_score, axis=0)

        # Fine sub-voxel deduplication (0.20 * voxel_size): keeps ~450k-550k razor-sharp single-shell splats
        order = np.argsort(-scores)
        xyz, nrms, colors = xyz[order], nrms[order], colors[order]
        cell = max(1e-5, self.voxel_size * 0.20)
        q = np.round(xyz / cell).astype(np.int64)
        keys = (q[:, 0] * 73856093) ^ (q[:, 1] * 19349663) ^ (q[:, 2] * 83492791)
        _, first_idx = np.unique(keys, return_index=True)
        keep = np.sort(first_idx)
        xyz, nrms, colors = xyz[keep], nrms[keep], colors[keep]

        # Remove detached stray islands via coarse 3D grid connected components (keep components >= 5% of main body)
        if len(xyz) > 500:
            c_step = max(1e-4, self.voxel_size * 5.0)
            cq = np.floor((xyz - np.min(xyz, axis=0)) / c_step).astype(np.int32)
            c_keys = (cq[:, 0].astype(np.int64) * 73856093) ^ (cq[:, 1].astype(np.int64) * 19349663) ^ (cq[:, 2].astype(np.int64) * 83492791)
            uniq_c, inv_c, counts_c = np.unique(c_keys, return_inverse=True, return_counts=True)
            # Map each occupied coarse cell to its (x, y, z) tuple for 26-neighbor BFS
            first_c = np.zeros(len(uniq_c), dtype=np.int32)
            # Fast unique representative per cell
            order_u = np.argsort(inv_c)
            inv_sorted = inv_c[order_u]
            split_idx = np.flatnonzero(np.diff(inv_sorted)) + 1
            starts = np.concatenate(([0], split_idx))
            first_c = order_u[starts]
            cell_coords = cq[first_c]
            coord_to_cid = {(int(cx), int(cy), int(cz)): cid for cid, (cx, cy, cz) in enumerate(cell_coords)}
            visited = np.zeros(len(uniq_c), dtype=bool)
            comp_id = np.full(len(uniq_c), -1, dtype=np.int32)
            comp_sizes = []
            for start_cid in range(len(uniq_c)):
                if visited[start_cid]:
                    continue
                queue = [start_cid]
                visited[start_cid] = True
                c_idx = len(comp_sizes)
                pt_total = 0
                head = 0
                while head < len(queue):
                    cur = queue[head]; head += 1
                    comp_id[cur] = c_idx
                    pt_total += int(counts_c[cur])
                    cx, cy, cz = int(cell_coords[cur, 0]), int(cell_coords[cur, 1]), int(cell_coords[cur, 2])
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            for dz in (-1, 0, 1):
                                if dx == 0 and dy == 0 and dz == 0:
                                    continue
                                nb = coord_to_cid.get((cx + dx, cy + dy, cz + dz))
                                if nb is not None and not visited[nb]:
                                    visited[nb] = True
                                    queue.append(nb)
                comp_sizes.append(pt_total)
            if comp_sizes:
                max_comp = max(comp_sizes)
                valid_comps = np.array([sz >= max_comp * 0.05 for sz in comp_sizes], dtype=bool)
                pt_keep = valid_comps[comp_id[inv_c]]
                if int(pt_keep.sum()) > 200:
                    xyz, nrms, colors = xyz[pt_keep], nrms[pt_keep], colors[pt_keep]

        if len(xyz) > max_points:
            sel = np.linspace(0, len(xyz) - 1, max_points, dtype=np.int32)
            xyz, nrms, colors = xyz[sel], nrms[sel], colors[sel]

        # Normalize to Studio WebGL2 viewer space
        ctr = np.median(xyz, axis=0)
        span = max(1e-4, float(np.max(np.ptp(xyz, axis=0))))
        world_scale = 2.2 / span
        xyz = (xyz - ctr) * world_scale
        xyz[:, 2] = -xyz[:, 2]
        nrms[:, 2] = -nrms[:, 2]
        nrms /= np.maximum(np.linalg.norm(nrms, axis=-1, keepdims=True), 1e-6)

        up = np.zeros_like(nrms)
        up[:, 1] = 1.0
        alt = np.abs(nrms[:, 1]) > 0.9
        up[alt] = np.array([1.0, 0.0, 0.0], dtype=np.float32)
        tx = np.cross(up, nrms)
        tx /= np.maximum(np.linalg.norm(tx, axis=-1, keepdims=True), 1e-6)
        ty = np.cross(nrms, tx)
        ty /= np.maximum(np.linalg.norm(ty, axis=-1, keepdims=True), 1e-6)

        quats = basis_to_quaternion_u8(tx, ty, nrms)
        pitch = self.voxel_size * world_scale * 0.38
        scales = np.tile(np.array([[pitch * 1.15, pitch * 1.15, pitch * 0.22]], dtype=np.float32), (len(xyz), 1))
        alphas = np.full((len(xyz),), 252, dtype=np.uint8)
        return xyz, nrms, colors, quats, scales, alphas

    def export_obj_mesh(self, out_path: Path, min_weight: float = 0.35) -> Path:
        """Export true multi-view fused Surface-Net .OBJ mesh directly from the shared TSDF volume."""
        f = self.tsdf
        w = self.weight
        gx, gy, gz = self._compute_gradients()

        # Find active surface cells (cubes whose 8 corners straddle zero with sufficient weight)
        c000 = f[:-1, :-1, :-1]; c100 = f[1:, :-1, :-1]; c010 = f[:-1, 1:, :-1]; c110 = f[1:, 1:, :-1]
        c001 = f[:-1, :-1, 1:]; c101 = f[1:, :-1, 1:]; c011 = f[:-1, 1:, 1:]; c111 = f[1:, 1:, 1:]
        wmin = np.minimum.reduce([
            w[:-1, :-1, :-1], w[1:, :-1, :-1], w[:-1, 1:, :-1], w[1:, 1:, :-1],
            w[:-1, :-1, 1:], w[1:, :-1, 1:], w[:-1, 1:, 1:], w[1:, 1:, 1:],
        ])
        fmin = np.minimum.reduce([c000, c100, c010, c110, c001, c101, c011, c111])
        fmax = np.maximum.reduce([c000, c100, c010, c110, c001, c101, c011, c111])
        active = (fmin <= 0.0) & (fmax > 0.0) & (wmin >= min_weight)
        ax, ay, az = np.where(active)

        if len(ax) == 0:
            out_path.write_text("# Empty TSDF Mesh\n", encoding="utf-8")
            return out_path

        # Place one vertex per active cell at cell center shifted by -f/grad, normalized to viewer space
        px = self.bbox_min[0] + (ax + 1.0) * self.voxel_size
        py = self.bbox_min[1] + (ay + 1.0) * self.voxel_size
        pz = self.bbox_min[2] + (az + 1.0) * self.voxel_size
        pts = np.stack([px, py, pz], axis=-1).astype(np.float32)

        nx_v = -(gx[ax, ay, az] + gx[ax + 1, ay + 1, az + 1]) * 0.5
        ny_v = -(gy[ax, ay, az] + gy[ax + 1, ay + 1, az + 1]) * 0.5
        nz_v = -(gz[ax, ay, az] + gz[ax + 1, ay + 1, az + 1]) * 0.5
        nrms = np.stack([nx_v, ny_v, nz_v], axis=-1).astype(np.float32)
        nrms /= np.maximum(np.linalg.norm(nrms, axis=-1, keepdims=True), 1e-6)
        f_cell = (f[ax, ay, az] + f[ax + 1, ay + 1, az + 1]) * 0.5
        pts = pts + np.clip(f_cell * self.trunc, -0.48 * self.voxel_size, 0.48 * self.voxel_size)[:, None] * nrms

        ctr = np.median(pts, axis=0)
        span = max(1e-4, float(np.max(np.ptp(pts, axis=0))))
        world_scale = 2.2 / span
        pts = (pts - ctr) * world_scale
        pts[:, 2] = -pts[:, 2]
        nrms[:, 2] = -nrms[:, 2]

        v_idx = np.full(active.shape, -1, dtype=np.int32)
        v_idx[ax, ay, az] = np.arange(1, len(ax) + 1, dtype=np.int32)

        lines = ["# Think Mechanics Shared-World TSDF Multi-View Mesh\n"]
        for p, n in zip(pts, nrms):
            lines.append(f"v {p[0]:.5f} {-p[1]:.5f} {p[2]:.5f}\n")
            lines.append(f"vn {n[0]:.5f} {-n[1]:.5f} {n[2]:.5f}\n")

        # Connect neighboring active cells into quads (split into 2 triangles) across the 3 orthogonal planes
        sx, sy, sz = active.shape
        # XY plane quads around Z-crossing edges
        for x in range(1, sx):
            for y in range(1, sy):
                zs_c = np.where(active[x, y, :-1] & active[x - 1, y, :-1] & active[x - 1, y - 1, :-1] & active[x, y - 1, :-1])[0]
                for z in zs_c:
                    if (f[x, y, z] <= 0) != (f[x, y, z + 1] <= 0):
                        a, b, c, d = v_idx[x, y, z], v_idx[x - 1, y, z], v_idx[x - 1, y - 1, z], v_idx[x, y - 1, z]
                        lines.append(f"f {a}//{a} {b}//{b} {c}//{c}\n")
                        lines.append(f"f {a}//{a} {c}//{c} {d}//{d}\n")
        # XZ plane quads around Y-crossing edges
        for x in range(1, sx):
            for z in range(1, sz):
                ys_c = np.where(active[x, :-1, z] & active[x - 1, :-1, z] & active[x - 1, :-1, z - 1] & active[x, :-1, z - 1])[0]
                for y in ys_c:
                    if (f[x, y, z] <= 0) != (f[x, y + 1, z] <= 0):
                        a, b, c, d = v_idx[x, y, z], v_idx[x - 1, y, z], v_idx[x - 1, y, z - 1], v_idx[x, y, z - 1]
                        lines.append(f"f {a}//{a} {b}//{b} {c}//{c}\n")
                        lines.append(f"f {a}//{a} {c}//{c} {d}//{d}\n")
        # YZ plane quads around X-crossing edges
        for y in range(1, sy):
            for z in range(1, sz):
                xs_c = np.where(active[:-1, y, z] & active[:-1, y - 1, z] & active[:-1, y - 1, z - 1] & active[:-1, y, z - 1])[0]
                for x in xs_c:
                    if (f[x, y, z] <= 0) != (f[x + 1, y, z] <= 0):
                        a, b, c, d = v_idx[x, y, z], v_idx[x, y - 1, z], v_idx[x, y - 1, z - 1], v_idx[x, y, z - 1]
                        lines.append(f"f {a}//{a} {b}//{b} {c}//{c}\n")
                        lines.append(f"f {a}//{a} {c}//{c} {d}//{d}\n")

        out_path.write_text("".join(lines), encoding="utf-8")
        return out_path


def _select_neighbor_views(target_idx: int, valid_views: list[int], poses: dict, max_neighbors: int = 3) -> list[int]:
    Rt, tt = poses[target_idx]
    Ct = -Rt.T @ tt
    scored = []
    for j in valid_views:
        if j == target_idx:
            continue
        Rj, tj = poses[j]
        Cj = -Rj.T @ tj
        dist = float(np.linalg.norm(Cj - Ct))
        scored.append((dist, j))
    scored.sort(key=lambda x: x[0])
    return [j for _, j in scored[:max_neighbors]]


def _build_tsdf_session(
    image_paths: list[Path],
    cfg: dict,
    scene_type: str = "studio_object",
    bilateral_strength: float = 1.0,
    cull_bg: bool | None = None,
    use_grabcut: bool = False,
) -> dict:
    """Run full native-resolution SfM + per-view MVS + Shared-World TSDF fusion."""
    views_data = []
    for p in image_paths:
        rgb_i = np.array(Image.open(p).convert("RGB"), dtype=np.uint8)
        views_data.append(_analyze_view_native(rgb_i, cfg, cull_bg=cull_bg, use_grabcut=use_grabcut))

    kb = _get_process_kb()
    sfm = _estimate_calibrated_poses(views_data, kb=kb)
    if sfm is None:
        return {"calibrated": False, "views_data": views_data}

    poses = sfm["poses"]
    valid_views = sfm["valid_views"]
    X_anchor = sfm["X_anchor"]
    reproj_stats = sfm["reproj_stats"]

    # Compute tight world bounding box from anchor landmarks + foreground frustum
    v0 = views_data[0]
    fg_y, fg_x = np.where(v0["fg_mask"])
    z_med = float(np.median(X_anchor[:, 2]))
    z_span = max(0.35, float(np.percentile(X_anchor[:, 2], 95) - np.percentile(X_anchor[:, 2], 5)))
    if len(fg_x) > 50:
        rays_fg = (v0["K_inv"] @ np.stack([fg_x[::8], fg_y[::8], np.ones_like(fg_x[::8])], axis=0)).T
        pts_near = rays_fg * max(0.2, z_med - 0.85 * z_span)
        pts_far = rays_fg * (z_med + 0.95 * z_span)
        all_b = np.vstack([X_anchor, pts_near, pts_far])
    else:
        all_b = X_anchor

    b_min = np.percentile(all_b, 1, axis=0)
    b_max = np.percentile(all_b, 99, axis=0)
    margin = np.maximum((b_max - b_min) * 0.16, 0.08)
    tsdf_vol = TSDFVolume(b_min - margin, b_max + margin, max_dim=240)

    z_min_w = float(b_min[2] - margin[2])
    z_max_w = float(b_max[2] + margin[2])

    # Pass 1: Per-view MVS depth & confidence
    z_maps, conf_maps = {}, {}
    nbr_map = {}
    for idx in valid_views:
        nbrs = _select_neighbor_views(idx, valid_views, poses, max_neighbors=3)
        nbr_map[idx] = nbrs
        z_i, conf_i = _compute_view_mvs_depth(
            idx, views_data, poses, nbrs, z_min_w, z_max_w, X_anchor, cfg,
            scene_type=scene_type, bilateral_strength=bilateral_strength,
        )
        z_maps[idx] = z_i
        conf_maps[idx] = conf_i

    # Pass 2: Occlusion-aware multi-neighbor geometric depth consistency (Stage 4 KB v1.2)
    kb = _get_process_kb()
    tol_rel = float(kb.get_gate("S4_DENSE_MVS_DEPTH", "cross_view_depth_rel_err", 0.055)) if kb else 0.055
    for idx in valid_views:
        nbrs = nbr_map[idx]
        if not nbrs:
            continue
        vi = views_data[idx]
        Ri, ti = poses[idx]
        hi, wi = vi["h"], vi["w"]
        ys_i, xs_i = np.mgrid[0:hi, 0:wi]
        z_i = z_maps[idx]
        Xc_i = (vi["K_inv"] @ np.stack([xs_i.ravel(), ys_i.ravel(), np.ones(hi * wi)], axis=0)) * z_i.ravel()[None, :]
        Xw_i = Ri.T @ (Xc_i - ti)

        min_rel_err = np.full((hi, wi), 999.0, dtype=np.float32)
        has_visible_nbr = np.zeros((hi, wi), dtype=bool)
        for j in nbrs:
            vj = views_data[j]
            Rj, tj = poses[j]
            hj, wj = vj["h"], vj["w"]
            Xc_j = Rj @ Xw_i + tj
            pz_j = Xc_j[2].reshape(hi, wi)
            proj_j = vj["K"] @ Xc_j
            pz_safe = np.where(np.abs(proj_j[2]) < 1e-6, 1e-6, proj_j[2])
            uj = np.round(proj_j[0] / pz_safe).astype(np.int32).reshape(hi, wi)
            vj_y = np.round(proj_j[1] / pz_safe).astype(np.int32).reshape(hi, wi)
            in_j = (pz_j > 0.1) & (uj >= 0) & (uj < wj) & (vj_y >= 0) & (vj_y < hj)
            vis_j = np.zeros((hi, wi), dtype=bool)
            vis_j[in_j] = vj["fg_core"][vj_y[in_j], uj[in_j]] & (conf_maps[j][vj_y[in_j], uj[in_j]] >= 0.20)
            if not np.any(vis_j):
                continue
            rel_err = np.full((hi, wi), 999.0, dtype=np.float32)
            rel_err[vis_j] = np.abs(pz_j[vis_j] - z_maps[j][vj_y[vis_j], uj[vis_j]]) / np.maximum(pz_j[vis_j], 1e-4)
            min_rel_err = np.minimum(min_rel_err, rel_err)
            has_visible_nbr |= vis_j

        inconsistent = has_visible_nbr & vi["fg_core"] & (min_rel_err > tol_rel)
        conf_maps[idx][inconsistent] *= 0.30

    # Pass 3: Shared-World Volumetric TSDF Integration (Stage 5)
    ref_depth_norm = None
    ref_conf = None
    for idx in valid_views:
        vi = views_data[idx]
        Ri, ti = poses[idx]
        tsdf_vol.integrate_view(vi["rgb"], z_maps[idx], conf_maps[idx], vi["fg_mask"], vi["fg_core"], vi["K"], Ri, ti)
        if idx == 0:
            z_i = z_maps[idx]
            z_lo_r, z_hi_r = float(np.percentile(z_i[vi["fg_core"]], 2)), float(np.percentile(z_i[vi["fg_core"]], 98))
            ref_depth_norm = np.clip((z_hi_r - z_i) / max(z_hi_r - z_lo_r, 1e-4), 0.0, 1.0).astype(np.float32)
            ref_conf = conf_maps[idx]

    mean_reproj = round(float(np.mean([reproj_stats[v] for v in valid_views if v != 0])), 2) if len(valid_views) > 1 else 0.0
    return {
        "calibrated": True,
        "tsdf_vol": tsdf_vol,
        "views_data": views_data,
        "poses": poses,
        "valid_views": valid_views,
        "z_maps": z_maps,
        "conf_maps": conf_maps,
        "X_anchor": X_anchor,
        "uv_anchor": sfm["uv_anchor"],
        "reg_obs": sfm["reg_obs"],
        "z_med": sfm["z_med"],
        "z_min_w": z_min_w,
        "z_max_w": z_max_w,
        "mean_reproj_px": mean_reproj,
        "reproj_stats": reproj_stats,
        "ref_depth_norm": ref_depth_norm,
        "ref_conf": ref_conf,
    }


def process_multi_images(
    image_paths: list[Path],
    out_dir: Path,
    scene_type: str = "studio_object",
    bilateral_strength: float = 1.0,
    cull_bg: bool | None = None,
    use_grabcut: bool = False,
    db_path: Path | None = None,
    max_points: int | None = None,
) -> dict | None:
    """Process 1 or more images: 1 -> deterministic SfS+Volume; 2+ -> Shared-World Calibrated SfM + MVS + TSDF Fusion."""
    if len(image_paths) == 1:
        process_image(
            image_paths[0], out_dir, scene_type=scene_type, bilateral_strength=bilateral_strength,
            cull_bg=cull_bg, use_grabcut=use_grabcut, db_path=db_path, max_points=max_points,
        )
        return None

    out_dir.mkdir(parents=True, exist_ok=True)
    active_db = db_path if db_path is not None else (UNIFIED_DB_PATH if UNIFIED_DB_PATH.exists() else LEGACY_DB_PATH)
    cfg = load_db_config(db_path=active_db, scene_type=scene_type)
    if max_points is not None and max_points > 0:
        cfg["max_points"] = int(max_points)

    tsdf_state = _build_tsdf_session(
        image_paths, cfg, scene_type=scene_type, bilateral_strength=bilateral_strength,
        cull_bg=cull_bg, use_grabcut=use_grabcut,
    )
    if not tsdf_state.get("calibrated"):
        print("[TM Shared-World TSDF] Wide calibrated pair not found; falling back to single-view reference depth.")
        process_image(
            image_paths[0], out_dir, scene_type=scene_type, bilateral_strength=bilateral_strength,
            cull_bg=cull_bg, use_grabcut=use_grabcut, db_path=db_path, max_points=max_points,
        )
        return None

    tsdf_vol: TSDFVolume = tsdf_state["tsdf_vol"]
    v0 = tsdf_state["views_data"][0]
    stem = image_paths[0].stem

    depth_ref = tsdf_state["ref_depth_norm"]
    conf_ref = tsdf_state["ref_conf"]
    normals_ref, _, _ = compute_normal_and_tangent_basis(depth_ref, tau_jump=cfg["tau_jump"])
    p16, _, _, _ = export_maps(depth_ref, normals_ref, conf_ref, out_dir, stem)

    xyz, nrms, colors, quats, scales, alphas = tsdf_vol.extract_hd_surface_splats(
        tsdf_state["views_data"], tsdf_state["poses"], tsdf_state["valid_views"],
        tsdf_state["z_maps"], tsdf_state["conf_maps"], max_points=cfg["max_points"],
    )
    ply_path = export_ply(xyz, colors, out_dir / f"{stem}_multi_cloud.ply", normals=nrms)
    splat_path = export_splat(xyz, colors, quats, out_dir / f"{stem}_multi_cloud.splat", scales=scales, alphas=alphas)
    obj_path = tsdf_vol.export_obj_mesh(out_dir / f"{stem}_multi_mesh.obj")

    n_conv = len(tsdf_state["valid_views"])
    print(f"[TM Shared-World TSDF v5.0] {n_conv}/{len(image_paths)} views fused -> {len(xyz):,} splats | mean_reproj={tsdf_state['mean_reproj_px']}px | landmarks={len(tsdf_state['X_anchor'])}")
    print(f"  - 16-bit Depth : {p16}")
    print(f"  -  ASCII .PLY  : {ply_path}")
    print(f"  - Binary .SPLAT: {splat_path}")
    print(f"  - Fused .OBJ   : {obj_path}")
    return tsdf_state

def audit_input_coverage(image_paths: list[Path]) -> dict:
    """Fast (~30-50 ms/photo) 480p ORB feature overlap & baseline audit before rendering."""
    import time
    t0 = time.perf_counter()
    warnings: list[str] = []
    overlap_pairs: list[dict] = []
    if len(image_paths) <= 1:
        per_view_1 = []
        if len(image_paths) == 1:
            im1 = Image.open(image_paths[0]).convert("RGB")
            im1.thumbnail((480, 480))
            arr1 = np.array(im1, dtype=np.uint8)
            rgb_f1 = arr1.astype(np.float32) / 255.0
            h1, w1, _ = rgb_f1.shape
            ps1 = max(8, min(h1, w1) // 20)
            c1 = np.concatenate([
                rgb_f1[:ps1, :ps1].reshape(-1, 3), rgb_f1[:ps1, -ps1:].reshape(-1, 3),
                rgb_f1[-ps1:, :ps1].reshape(-1, 3), rgb_f1[-ps1:, -ps1:].reshape(-1, 3),
            ], axis=0)
            bg_s1 = round(float(np.std(np.linalg.norm(c1 - np.median(c1, axis=0), axis=-1))), 4)
            det1 = cv2.ORB_create(nfeatures=800)
            kp1, _ = det1.detectAndCompute(cv2.cvtColor(arr1, cv2.COLOR_RGB2GRAY), None)
            per_view_1.append({"name": image_paths[0].name, "role": "ref", "keypoints": len(kp1 or []), "bg_std": bg_s1, "uniform_bg": bg_s1 <= 0.085, "inliers": len(kp1 or []), "shift_px": 0.0, "status": "ref"})
        ms = (time.perf_counter() - t0) * 1000.0
        return {
            "views": len(image_paths),
            "audit_ms": round(ms, 1),
            "overlap_pairs": [],
            "per_view": per_view_1,
            "warnings": ["Single photo only — add +45° Front-Right, -45° Front-Left, and +25° Elevated photos for full 3D coverage."],
            "recommended_angles": ["Front-Right (+45°)", "Front-Left (-45°)", "Elevated (+25°)"],
        }

    det = cv2.ORB_create(nfeatures=800)
    matcher = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
    thumbs = []
    per_view = []
    for idx_v, ip in enumerate(image_paths[:12]):
        im = Image.open(ip).convert("RGB")
        im.thumbnail((480, 480))
        arr_rgb = np.array(im, dtype=np.uint8)
        rgb_f = arr_rgb.astype(np.float32) / 255.0
        hv, wv, _ = rgb_f.shape
        ps = max(8, min(hv, wv) // 20)
        corners = np.concatenate([
            rgb_f[:ps, :ps].reshape(-1, 3), rgb_f[:ps, -ps:].reshape(-1, 3),
            rgb_f[-ps:, :ps].reshape(-1, 3), rgb_f[-ps:, -ps:].reshape(-1, 3),
        ], axis=0)
        bg_med = np.median(corners, axis=0)
        bg_std = round(float(np.std(np.linalg.norm(corners - bg_med, axis=-1))), 4)
        g = cv2.cvtColor(arr_rgb, cv2.COLOR_RGB2GRAY)
        kp, des = det.detectAndCompute(g, None)
        kp_cnt = len(kp) if kp is not None else 0
        per_view.append({
            "name": ip.name,
            "role": "ref" if idx_v == 0 else f"view_{idx_v + 1}",
            "keypoints": kp_cnt,
            "bg_std": bg_std,
            "uniform_bg": bg_std <= 0.085,
            "inliers": kp_cnt if idx_v == 0 else 0,
            "shift_px": 0.0,
            "status": "ref" if idx_v == 0 else "pending",
        })
        thumbs.append((ip.name, g, kp, des))

    ref_name, g0, kp0, des0 = thumbs[0]
    weak_links = 0
    narrow_links = 0
    for name_i, gi, kpi, desi in thumbs[1:]:
        if des0 is None or desi is None or len(kp0) < 8 or len(kpi) < 8:
            overlap_pairs.append({"pair": f"{ref_name} <-> {name_i}", "inliers": 0, "shift_px": 0.0, "status": "no_overlap"})
            weak_links += 1
            continue
        matches = sorted(matcher.match(desi, des0), key=lambda m: m.distance)[:120]
        if len(matches) < 8:
            overlap_pairs.append({"pair": f"{ref_name} <-> {name_i}", "inliers": 0, "shift_px": 0.0, "status": "no_overlap"})
            weak_links += 1
            continue
        pts_i = np.float32([kpi[m.queryIdx].pt for m in matches])
        pts_0 = np.float32([kp0[m.trainIdx].pt for m in matches])
        _, inl = cv2.findHomography(pts_i, pts_0, cv2.RANSAC, 6.0)
        n_inl = int(inl.sum()) if inl is not None else 0
        shift_px = float(np.median(np.linalg.norm(pts_i - pts_0, axis=1))) if len(pts_i) else 0.0
        status = "ok"
        if n_inl < 8:
            status = "no_overlap"; weak_links += 1
        elif shift_px < 8.0:
            status = "narrow_baseline"; narrow_links += 1
        overlap_pairs.append({"pair": f"{ref_name} <-> {name_i}", "inliers": n_inl, "shift_px": round(shift_px, 1), "status": status})

    if weak_links:
        warnings.append(f"{weak_links} photo(s) have low overlap with {ref_name} — add an intermediate +22° bridge angle.")
    if narrow_links:
        warnings.append(f"{narrow_links} photo(s) are nearly identical to {ref_name} (<8px shift) — step further around the subject.")
    ms = (time.perf_counter() - t0) * 1000.0
    for pv_i, op in enumerate(overlap_pairs, start=1):
        if pv_i < len(per_view):
            per_view[pv_i]["inliers"] = op["inliers"]
            per_view[pv_i]["shift_px"] = op["shift_px"]
            per_view[pv_i]["status"] = op["status"]

    return {
        "views": len(image_paths),
        "audit_ms": round(ms, 1),
        "overlap_pairs": overlap_pairs,
        "per_view": per_view,
        "warnings": warnings,
        "recommended_angles": ["Right (+90°)", "Left (-90°)", "Back (180°)"] if len(image_paths) < 4 else [],
    }


def audit_splat_hemisphere(
    normals: np.ndarray,
    xyz: np.ndarray | None = None,
    aligned_views: int | None = None,
    total_views: int | None = None,
    poses: dict | None = None,
    obj_center: np.ndarray | None = None,
) -> dict:
    """Fast (~70 ms on 320k pts) 8-sector azimuth + elevation coverage audit."""
    import time
    t0 = time.perf_counter()
    n_pts = int(len(normals))
    sector_defs = [
        ("Front (0°)", 0), ("Front-Right (+45°)", 45), ("Right (+90°)", 90), ("Back-Right (+135°)", 135),
        ("Back (180°)", 180), ("Back-Left (-135°)", -135), ("Left (-90°)", -90), ("Front-Left (-45°)", -45),
    ]
    if n_pts == 0:
        return {"total_points": 0, "audit_ms": 0.0, "sectors": [], "missing_angles": [s[0] for s in sector_defs], "elevation_min": 0.0, "elevation_max": 0.0, "aligned_views": aligned_views or 0, "total_views": total_views or 0}

    nrm = normals.astype(np.float32)
    az_nrm = np.degrees(np.arctan2(nrm[:, 0], nrm[:, 2]))
    el = np.degrees(np.arcsin(np.clip(-nrm[:, 1], -1.0, 1.0)))
    bins_nrm = (np.floor((az_nrm + 22.5) / 45.0).astype(np.int32)) % 8
    counts = np.bincount(bins_nrm, minlength=8).astype(np.float64)

    cam_azimuths = []
    if poses and obj_center is not None and len(poses) > 0:
        ctr_w = np.asarray(obj_center, dtype=np.float64).reshape(3, 1)
        R0_cam, t0_cam = poses.get(0, (np.eye(3), np.zeros((3, 1))))
        v0_ray = (-R0_cam.T @ t0_cam) - ctr_w
        az0 = float(np.degrees(np.arctan2(v0_ray[0, 0], -v0_ray[2, 0])))
        for idx_p, (Rp, tp) in poses.items():
            Cp = -Rp.T @ tp
            vp = Cp - ctr_w
            az_p = float(np.degrees(np.arctan2(vp[0, 0], -vp[2, 0]))) - az0
            az_p = ((az_p + 180.0) % 360.0) - 180.0
            cam_azimuths.append(az_p)
    elif xyz is not None and len(xyz) == n_pts:
        # Single-view fallback when no calibrated multi-view poses exist
        pass
    counts = np.round(counts).astype(np.int64)

    sectors = []
    missing = []
    for i, (name, deg) in enumerate(sector_defs):
        cnt = int(counts[i])
        pct = round(cnt / float(n_pts) * 100.0, 1)
        if cam_azimuths:
            min_d = min(abs(((deg - ca + 180.0) % 360.0) - 180.0) for ca in cam_azimuths)
            status = "ok" if min_d <= 35.0 else ("low" if min_d <= 55.0 else "gap")
        else:
            status = "gap" if pct < 2.0 else ("low" if pct < 6.0 else "ok")
        sectors.append({"name": name, "deg": deg, "count": cnt, "pct": pct, "status": status})
        if status == "gap":
            missing.append(name)

    ms = (time.perf_counter() - t0) * 1000.0
    return {
        "total_points": n_pts,
        "audit_ms": round(ms, 1),
        "sectors": sectors,
        "missing_angles": missing,
        "elevation_min": round(float(el.min()), 1),
        "elevation_max": round(float(el.max()), 1),
        "aligned_views": aligned_views,
        "total_views": total_views,
    }


def _normals_from_splat_bytes(raw: bytes) -> np.ndarray:
    n_pts = len(raw) // 32
    if n_pts == 0:
        return np.zeros((0, 3), dtype=np.float32)
    arr = np.frombuffer(raw[: n_pts * 32], dtype=np.uint8).reshape(n_pts, 32)
    q = (arr[:, 28:32].astype(np.float32) - 128.0) / 128.0
    q /= np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-6)
    qw, qx, qy, qz = q[:, 0], q[:, 1], q[:, 2], q[:, 3]
    nx = 2.0 * (qx * qz + qw * qy)
    ny = 2.0 * (qy * qz - qw * qx)
    nz = 1.0 - 2.0 * (qx * qx + qy * qy)
    return np.stack([nx, ny, nz], axis=-1).astype(np.float32)


def serve_render_engine(port: int, default_out: Path, default_db: Path, open_browser: bool = True) -> None:
    """Persistent local HTTP Render Server so START.bat only needs to be run once per session."""
    import base64
    import tempfile
    import threading
    import webbrowser
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    session: dict = {
        "ref_rgb": None, "ref_depth": None, "cfg": None, "out_dir": default_out, "stem": "session",
        "xyz": None, "nrms": None, "colors": None, "quats": None, "scales": None, "alphas": None,
        "tsdf_state": None, "aligned_views": 0, "lock": threading.Lock(),
    }

    def _apply_settings(cfg: dict, settings: dict) -> tuple[bool | None, bool, float, int]:
        mp = int(settings.get("max_points") or cfg["max_points"])
        cfg["max_points"] = max(25000, min(600000, mp))
        if "scale_z" in settings and settings["scale_z"]:
            cfg["scale_z"] = float(settings["scale_z"])
        bg_mode = str(settings.get("bg_mode", "auto"))
        cull_bg = False if bg_mode == "full" else (True if bg_mode in ("uniform", "grabcut") else None)
        use_grabcut = bg_mode == "grabcut"
        smooth = float(settings.get("smooth", 1.0))
        max_kf = int(settings.get("max_keyframes", 48))
        return cull_bg, use_grabcut, smooth, max_kf

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            print(f"[TM Engine :{port}] " + (fmt % args))

        def _cors(self):
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")

        def _json(self, code: int, payload: dict):
            body = json.dumps(payload).encode("utf-8")
            self.send_response(code)
            self._cors()
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self):
            self.send_response(204)
            self._cors()
            self.end_headers()

        def do_GET(self):
            if self.path == "/api/health":
                self._json(200, {
                    "ok": True,
                    "version": "6.3-HD-TSDF-KB",
                    "has_active_session": session["xyz"] is not None,
                    "aligned_views": session["aligned_views"],
                })
                return
            studio_html = Path(__file__).with_name("think_mechanics_motion_visual_fx_studio_v13.html")
            if self.path in ("/", "/index.html") and studio_html.exists():
                raw = studio_html.read_bytes()
                self.send_response(200)
                self._cors()
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return
            self._json(404, {"ok": False, "error": "Not found"})

        def do_POST(self):
            try:
                length = int(self.headers.get("Content-Length", "0"))
                data = json.loads(self.rfile.read(length).decode("utf-8"))
                files_in = data.get("files") or []
                settings = data.get("settings") or {}
                if not files_in:
                    self._json(400, {"ok": False, "error": "No files provided"})
                    return

                with tempfile.TemporaryDirectory() as td:
                    td_p = Path(td)
                    saved_paths: list[Path] = []
                    for idx, item in enumerate(files_in):
                        fname = Path(item.get("name") or f"upload_{idx}.png").name
                        b64 = item.get("b64", "")
                        if "," in b64:
                            b64 = b64.split(",", 1)[1]
                        fp = td_p / fname
                        fp.write_bytes(base64.b64decode(b64))
                        saved_paths.append(fp)

                    if self.path == "/api/audit":
                        img_paths = [sp for sp in saved_paths if sp.suffix.lower() not in VIDEO_EXTS]
                        self._json(200, {"ok": True, "pre_audit": audit_input_coverage(img_paths)})
                        return

                    if self.path == "/api/render":
                        with session["lock"]:
                            active_db = default_db if default_db.exists() else LEGACY_DB_PATH
                            cfg = load_db_config(db_path=active_db, scene_type=settings.get("scene", "studio_object"))
                            cull_bg, use_grabcut, smooth, max_kf = _apply_settings(cfg, settings)
                            out_dir = default_out
                            out_dir.mkdir(parents=True, exist_ok=True)

                            vid_paths = [sp for sp in saved_paths if sp.suffix.lower() in VIDEO_EXTS]
                            img_paths = [sp for sp in saved_paths if sp.suffix.lower() not in VIDEO_EXTS]
                            pre_audit = audit_input_coverage(img_paths)

                            if vid_paths:
                                vp = vid_paths[0]
                                process_video(
                                    vp, out_dir, scene_type=settings.get("scene", "studio_object"),
                                    cull_bg=cull_bg, use_grabcut=use_grabcut, db_path=active_db,
                                    max_points=cfg["max_points"], max_keyframes=max_kf,
                                )
                                splat_file = out_dir / f"{vp.stem}_video_cloud.splat"
                                raw_splat = splat_file.read_bytes()
                                cov = audit_splat_hemisphere(_normals_from_splat_bytes(raw_splat))
                                session.update({"xyz": None, "aligned_views": 1, "stem": vp.stem, "cfg": cfg})
                            else:
                                tsdf_state = process_multi_images(
                                    img_paths, out_dir, scene_type=settings.get("scene", "studio_object"),
                                    bilateral_strength=smooth, cull_bg=cull_bg, use_grabcut=use_grabcut,
                                    db_path=active_db, max_points=cfg["max_points"],
                                )
                                stem = img_paths[0].stem
                                suffix = "_multi_cloud.splat" if (len(img_paths) > 1 and tsdf_state is not None) else "_cloud.splat"
                                splat_file = out_dir / f"{stem}{suffix}"
                                if not splat_file.exists():
                                    splat_file = out_dir / f"{stem}_cloud.splat"
                                raw_splat = splat_file.read_bytes()
                                nrms_s = _normals_from_splat_bytes(raw_splat)
                                arr_r = np.frombuffer(raw_splat, dtype=np.uint8).reshape(len(raw_splat) // 32, 32)
                                xyz_r = np.frombuffer(arr_r[:, :12].tobytes(), dtype=np.float32).reshape(-1, 3)
                                n_aligned = len(tsdf_state["valid_views"]) if tsdf_state else 1
                                obj_ctr = np.median(tsdf_state["X_anchor"], axis=0) if tsdf_state else None
                                cov = audit_splat_hemisphere(nrms_s, xyz=xyz_r, aligned_views=n_aligned, total_views=len(img_paths), poses=(tsdf_state["poses"] if tsdf_state else None), obj_center=obj_ctr)

                                # Cache shared TSDF state for incremental /api/add-angle
                                ref_rgb = np.array(Image.open(img_paths[0]).convert("RGB"), dtype=np.uint8)
                                ref_d = tsdf_state["ref_depth_norm"] if tsdf_state else refine_and_compose_depth(ref_rgb, cfg, scene_type=settings.get("scene", "studio_object"), bilateral_strength=smooth)[0]
                                arr = np.frombuffer(raw_splat, dtype=np.uint8).reshape(len(raw_splat) // 32, 32)
                                session.update({
                                    "ref_rgb": ref_rgb, "ref_depth": ref_d, "cfg": cfg, "out_dir": out_dir, "stem": stem,
                                    "tsdf_state": tsdf_state,
                                    "xyz": np.frombuffer(arr[:, :12].tobytes(), dtype=np.float32).reshape(-1, 3).copy(),
                                    "scales": np.frombuffer(arr[:, 12:24].tobytes(), dtype=np.float32).reshape(-1, 3).copy(),
                                    "colors": arr[:, 24:27].copy(),
                                    "alphas": arr[:, 27].copy(),
                                    "quats": arr[:, 28:32].copy(),
                                    "nrms": nrms_s,
                                    "aligned_views": n_aligned,
                                })

                            n_views_r = max(1, len(img_paths))
                            self._json(200, {
                                "ok": True,
                                "splat_name": splat_file.name,
                                "splat_b64": base64.b64encode(raw_splat).decode("ascii"),
                                "pre_audit": pre_audit,
                                "coverage": cov,
                                "splat_intel": {
                                    "target_points": int(cfg["max_points"]),
                                    "per_view_budget": max(15000, int(cfg["max_points"]) // n_views_r),
                                    "rendered_points": int(cov.get("total_points", 0)),
                                    "aligned_views": int(cov.get("aligned_views") or n_views_r),
                                    "total_views": n_views_r,
                                },
                                "output_dir": str(out_dir),
                            })
                        return

                    if self.path == "/api/add-angle":
                        with session["lock"]:
                            if session["ref_rgb"] is None or session["xyz"] is None:
                                self._json(400, {"ok": False, "error": "No active image session — run an initial render first."})
                                return
                            cfg = dict(session["cfg"])
                            cull_bg, use_grabcut, smooth, _ = _apply_settings(cfg, settings)
                            scene_name = settings.get("scene", "studio_object")
                            out_dir = session["out_dir"]
                            stem = session["stem"]
                            tsdf_state = session.get("tsdf_state")

                            # If session started with 1 image, upgrade into a shared TSDF session with ref + new angle(s)
                            if tsdf_state is None:
                                img_buf = [session["ref_rgb"]] + [
                                    np.array(Image.open(sp).convert("RGB"), dtype=np.uint8)
                                    for sp in saved_paths if sp.suffix.lower() not in VIDEO_EXTS
                                ]
                                tmp_paths = []
                                for k_i, arr_i in enumerate(img_buf):
                                    tp = td_p / f"_session_view_{k_i}.png"
                                    Image.fromarray(arr_i).save(tp)
                                    tmp_paths.append(tp)
                                tsdf_state = _build_tsdf_session(tmp_paths, cfg, scene_type=scene_name, bilateral_strength=smooth, cull_bg=cull_bg, use_grabcut=use_grabcut)
                                if tsdf_state.get("calibrated"):
                                    session["tsdf_state"] = tsdf_state
                                    added_views = max(0, len(tsdf_state["valid_views"]) - 1)
                                else:
                                    added_views = 0
                            else:
                                views_data = tsdf_state["views_data"]
                                poses = tsdf_state["poses"]
                                valid_views = tsdf_state["valid_views"]
                                tsdf_vol: TSDFVolume = tsdf_state["tsdf_vol"]
                                v0 = views_data[0]
                                added_views = 0
                                for sp in saved_paths:
                                    if sp.suffix.lower() in VIDEO_EXTS:
                                        continue
                                    rgb_new = np.array(Image.open(sp).convert("RGB"), dtype=np.uint8)
                                    v_new = _analyze_view_native(rgb_new, cfg, cull_bg=cull_bg, use_grabcut=use_grabcut)
                                    reg_obs = tsdf_state.get("reg_obs") or {0: (tsdf_state["X_anchor"], tsdf_state["uv_anchor"])}
                                    ref_list = [(r_i, views_data[r_i], reg_obs[r_i][0], reg_obs[r_i][1]) for r_i in valid_views if r_i in reg_obs]
                                    solved_c = _solve_view_pnp_from_landmarks(v_new, ref_list, v0["K_inv"], tsdf_state["z_med"])
                                    solved = solved_c[:3] if solved_c is not None else None
                                    if solved is None:
                                        continue
                                    Rj, tvec, err = solved
                                    if err > 3.0:
                                        continue
                                    new_idx = len(views_data)
                                    views_data.append(v_new)
                                    poses[new_idx] = (Rj, tvec)
                                    valid_views.append(new_idx)
                                    tsdf_state["reproj_stats"][new_idx] = err
                                    nbrs = _select_neighbor_views(new_idx, valid_views, poses, max_neighbors=3)
                                    z_i, conf_i = _compute_view_mvs_depth(
                                        new_idx, views_data, poses, nbrs, tsdf_state["z_min_w"], tsdf_state["z_max_w"],
                                        tsdf_state["X_anchor"], cfg, scene_type=scene_name, bilateral_strength=smooth,
                                    )
                                    tsdf_state["z_maps"][new_idx] = z_i
                                    tsdf_state["conf_maps"][new_idx] = conf_i
                                    # Add projected observations for future chaining
                                    Pj_m = v_new["K"] @ np.hstack([Rj, tvec])
                                    Xa_n = tsdf_state["X_anchor"]
                                    pj_a = (Pj_m @ np.hstack([Xa_n, np.ones((len(Xa_n), 1))]).T).T
                                    pz_a = pj_a[:, 2]
                                    uv_a = pj_a[:, :2] / np.where(np.abs(pz_a[:, None]) < 1e-6, 1e-6, pz_a[:, None])
                                    in_b = (pz_a > 0.15) & (uv_a[:, 0] >= 0) & (uv_a[:, 0] < v_new["w"]) & (uv_a[:, 1] >= 0) & (uv_a[:, 1] < v_new["h"])
                                    if np.any(in_b) and "reg_obs" in tsdf_state:
                                        tsdf_state["reg_obs"][new_idx] = (Xa_n[in_b], uv_a[in_b])
                                    tsdf_vol.integrate_view(v_new["rgb"], z_i, conf_i, v_new["fg_mask"], v_new["fg_core"], v_new["K"], Rj, tvec)
                                    added_views += 1

                            if session.get("tsdf_state") and session["tsdf_state"].get("calibrated"):
                                ts_ok = session["tsdf_state"]
                                tv: TSDFVolume = ts_ok["tsdf_vol"]
                                xyz, nrms, colors, quats, scales, alphas = tv.extract_hd_surface_splats(
                                    ts_ok["views_data"], ts_ok["poses"], ts_ok["valid_views"],
                                    ts_ok["z_maps"], ts_ok["conf_maps"], max_points=cfg["max_points"],
                                )
                                session["xyz"], session["nrms"], session["colors"] = xyz, nrms, colors
                                session["quats"], session["scales"], session["alphas"] = quats, scales, alphas
                                session["aligned_views"] = len(session["tsdf_state"]["valid_views"])
                                tv.export_obj_mesh(out_dir / f"{stem}_multi_mesh.obj")

                            splat_file = out_dir / f"{stem}_multi_cloud.splat"
                            export_splat(session["xyz"], session["colors"], session["quats"], splat_file, scales=session["scales"], alphas=session["alphas"])
                            export_ply(session["xyz"], session["colors"], out_dir / f"{stem}_multi_cloud.ply", normals=session["nrms"])
                            raw_splat = splat_file.read_bytes()
                            ts_a = session.get("tsdf_state")
                            obj_ctr_a = np.median(ts_a["X_anchor"], axis=0) if ts_a else None
                            cov = audit_splat_hemisphere(session["nrms"], xyz=session["xyz"], aligned_views=session["aligned_views"], total_views=session["aligned_views"], poses=(ts_a["poses"] if ts_a else None), obj_center=obj_ctr_a)
                            self._json(200, {
                                "ok": True,
                                "splat_name": splat_file.name,
                                "splat_b64": base64.b64encode(raw_splat).decode("ascii"),
                                "coverage": cov,
                                "aligned_views": session["aligned_views"],
                                "added_views": added_views,
                                "total_points": len(session["xyz"]),
                            })
                        return

                    self._json(404, {"ok": False, "error": "Unknown endpoint"})
            except Exception as exc:
                self._json(500, {"ok": False, "error": str(exc)})

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    url = f"http://127.0.0.1:{port}/"
    print(f"[TM Render Server v4.2] Listening at {url}")
    print("  Keep this window open — run all renders & '+ Add Angle' merges directly from Studio v13!")
    if open_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[TM Render Server] Stopped.")
        server.server_close()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="TM Studio 100% AI-Free Deterministic Depth, Video Parallax & Point Cloud Generator (v4.1)"
    )
    parser.add_argument("inputs", nargs="*", help="1 or more images (PNG/JPG) or a video (MP4/MOV/WEBM)")
    parser.add_argument("-o", "--out", default=str(Path(__file__).with_name("tm_depth_output")), help="Output folder (defaults to tm_depth_output next to script)")
    parser.add_argument("--video", help="Explicit path to input video (.mp4/.mov/.webm) for DIS optical-flow parallax depth")
    parser.add_argument("--frame-step", type=int, default=4, help="Keyframe sampling stride for video parallax")
    parser.add_argument(
        "--scene",
        choices=["studio_object", "portrait_bust", "outdoor_horizon"],
        default="studio_object",
        help="Cue weight preset from tm_unified_studio_kb.db",
    )
    parser.add_argument("--stereo-right", help="Optional right-camera photo for StereoSGBM triangulation")
    parser.add_argument("--grabcut", action="store_true", help="Enable OpenCV GrabCut silhouette isolation")
    parser.add_argument("--smooth", type=float, default=1.0, help="Guided filter edge-snap strength")
    parser.add_argument("--keep-bg", action="store_true", help="Keep dark background points")
    parser.add_argument("--db", help="Path to unified SQLite KB (defaults to tm_unified_studio_kb.db)")
    parser.add_argument("--sync-drive-id", help="Sync latest SQLite KB from Google Drive file ID before running")
    parser.add_argument("--sync-url", help="Sync latest SQLite KB from direct HTTP/HTTPS URL before running")
    parser.add_argument("--max-points", type=int, help="Override max point cloud vertex budget (default 550000)")
    parser.add_argument("--serve", action="store_true", help="Start persistent local HTTP Render Server for Studio v13")
    parser.add_argument("--port", type=int, default=8765, help="Port for local Render Server (default 8765)")
    args = parser.parse_args()

    target_db = Path(args.db) if args.db else UNIFIED_DB_PATH
    if args.sync_drive_id or args.sync_url:
        import tm_kb_sync
        sync_url = (
            f"https://drive.google.com/uc?export=download&id={args.sync_drive_id}"
            if args.sync_drive_id
            else args.sync_url
        )
        tm_kb_sync.sync_db_from_url(sync_url, target_db)
        print(f"[TM Depth Engine] Synced live KB -> {target_db}")

    raw_inputs = list(args.inputs) if args.inputs else []
    if args.serve and not args.video and not raw_inputs:
        serve_render_engine(args.port, Path(args.out), target_db, open_browser=True)
        return
    if not args.video and not raw_inputs:
        try:
            import tkinter as tk
            from tkinter import filedialog
            root = tk.Tk()
            root.withdraw()
            picked = filedialog.askopenfilenames(
                title="Select 1+ Images or an MP4/MOV/WEBM Video for TM Depth Engine",
                filetypes=[
                    ("Images & Videos", "*.png *.jpg *.jpeg *.webp *.mp4 *.mov *.webm *.avi *.mkv *.m4v"),
                    ("Videos", "*.mp4 *.mov *.webm *.avi *.mkv *.m4v"),
                    ("Images", "*.png *.jpg *.jpeg *.webp"),
                ],
            )
            raw_inputs = list(picked)
        except Exception:
            pass

    in_video = args.video or (raw_inputs[0] if raw_inputs and Path(raw_inputs[0]).suffix.lower() in VIDEO_EXTS else None)
    if not in_video and not raw_inputs:
        parser.error("No image or video provided. Pass 1+ images, a video path, or --video <path>.")

    if in_video:
        process_video(
            Path(in_video),
            Path(args.out),
            scene_type=args.scene,
            cull_bg=False if args.keep_bg else None,
            use_grabcut=args.grabcut,
            db_path=target_db if target_db.exists() else None,
            max_points=args.max_points,
            frame_step=args.frame_step,
        )
    elif args.stereo_right and len(raw_inputs) == 1:
        process_image(
            Path(raw_inputs[0]),
            Path(args.out),
            scene_type=args.scene,
            bilateral_strength=args.smooth,
            cull_bg=False if args.keep_bg else None,
            use_grabcut=args.grabcut,
            stereo_right_path=Path(args.stereo_right),
            db_path=target_db if target_db.exists() else None,
            max_points=args.max_points,
        )
    else:
        process_multi_images(
            [Path(x) for x in raw_inputs],
            Path(args.out),
            scene_type=args.scene,
            bilateral_strength=args.smooth,
            cull_bg=False if args.keep_bg else None,
            use_grabcut=args.grabcut,
            db_path=target_db if target_db.exists() else None,
            max_points=args.max_points,
        )


if __name__ == "__main__":
    main()