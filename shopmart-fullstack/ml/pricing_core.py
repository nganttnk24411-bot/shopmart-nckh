"""V4-G decision step (greedyAW + PN-KM), integrated from thuyanh54/nckh (branch henry_dev) / frn_v4_model.py."""
import numpy as np
from scipy.optimize import minimize
from scipy.stats import nbinom

MIN_DAYS = 10
DEAD_ZONE = 0.011
G_BOUNDS = (-6.0, -0.3)
Q_CAP = (2.0, 5.0)
AW_CANDS, AW_VAL, AW_PRIOR_SD = (None, 42, 21), 7, 0.5


def nll_censored(theta, d, s, c, q, size, prior=None):
    A, g = np.exp(theta[0]), theta[1]
    p = size / (size + np.maximum(A * d**g, 1e-9))
    ll = nbinom.logpmf(s[~c], size, p[~c]).sum()
    if c.any():
        ll += nbinom.logsf(q[c] - 1, size, p[c]).sum()
    if prior is not None:
        ll -= 0.5 * ((g - prior[0]) / prior[1]) ** 2
    return -ll if np.isfinite(ll) else 1e12


def fit_learner(d, s, c, q, size, gamma0, prior=None):
    gamma0 = float(np.clip(gamma0, G_BOUNDS[0] + 1e-3, G_BOUNDS[1] - 1e-3))
    a0 = max(np.mean(s + 1) / np.mean(np.clip(d, 0.5, 1) ** gamma0), 1e-3)
    res = minimize(
        nll_censored,
        x0=[np.log(a0), gamma0],
        args=(d, s, c, q, size, prior),
        method="L-BFGS-B",
        bounds=[(np.log(a0 / 50), np.log(a0 * 50)), G_BOUNDS],
    )
    return float(np.exp(res.x[0])), float(res.x[1])


def choose_window(d, s, c, q, size, gamma0):
    """Pick the learning window that best predicts the last AW_VAL days."""
    t = len(d)
    te = t - AW_VAL
    if te < 14:
        return t, None
    g_full = fit_learner(d, s, c, q, size, gamma0)[1]
    best, best_w = np.inf, t
    val = slice(te, t)
    for w in AW_CANDS:
        if w is not None and w >= te:
            continue
        tr = slice(0 if w is None else te - w, te)
        prior = None if w is None else (g_full, AW_PRIOR_SD)
        A, g = fit_learner(d[tr], s[tr], c[tr], q[tr], size, gamma0, prior)
        score = nll_censored(np.array([np.log(A), g]), d[val], s[val], c[val], q[val], size)
        if score < best - 1e-9:
            best, best_w = score, (t if w is None else w)
    return best_w, (None if best_w == t else (g_full, AW_PRIOR_SD))


def lerner_discount(g, k):
    return float(np.clip(g * k / (1.0 + g) if g < -1.0 else 1.0, 0.70, 1.0))


def km_quantile(times_obs, times_cen, level):
    """Kaplan-Meier quantile of demand with censored days."""
    times = np.concatenate([times_obs, times_cen])
    events = np.concatenate([np.ones(len(times_obs)), np.zeros(len(times_cen))])
    order = np.argsort(times, kind="stable")
    times, events = times[order], events[order]
    n, surv, i = len(times), 1.0, 0
    while i < n:
        j = i
        while j < n and times[j] == times[i]:
            j += 1
        surv *= 1 - events[i:j].sum() / (n - i)
        if surv <= 1 - level:
            return float(max(times[i], 1e-3))
        i = j
    return float(max(times[-1] * 1.5, 1e-3))


def recommend(d, s, c, q, cost_ratio=0.5, size=1e4, gamma0=-2.0):
    """d: price / list price, s: units sold, c: sold out, q: units stocked (one entry per day)."""
    t = len(d)
    window, prior = choose_window(d, s, c, q, size, gamma0)
    w = slice(t - window, t)
    A, g = fit_learner(d[w], s[w], c[w], q[w], size, gamma0, prior)

    disc = lerner_discount(g, cost_ratio)
    if abs(disc - d[-1]) < DEAD_ZONE:
        disc = float(d[-1])

    level = np.clip((disc - cost_ratio) / disc, 0.01, 0.99)
    scale = d[w] ** g
    cw = c[w]
    qty = km_quantile((s[w] / scale)[~cw], (q[w] / scale)[cw], level) * disc**g
    qty = max(min(qty, Q_CAP[0] * s.max() + Q_CAP[1]), 1.0)
    return dict(
        discount=disc,
        order_qty=qty,
        elasticity=g,
        expected_demand=A * disc**g,
        window_days=window,
    )
