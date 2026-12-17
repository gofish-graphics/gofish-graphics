"""The threshold diagram: two labels at one tight spacing, turned to the
angle our check needs (asin) and to Plotly's (atan), drawn with real label
boxes (12 px tall, 1 px clearance on each side) at 4 times their size."""
import math

S = 4          # drawing scale
D = 18.8       # tick spacing, px (AutoGroupedWithY's product row)
ASC, DESC = 10, 2   # the label box about its baseline
W = 39         # "Laptops" at 12 px
PAD = 1


def rot(x, y, t):
    c, s = math.cos(t), math.sin(t)
    return (x * c - y * s, x * s + y * c)


def panel(ox, deg, title, ok):
    t = math.radians(deg)
    out = []
    # axis line and ticks
    out.append(f'<line x1="{ox-20}" y1="40" x2="{ox+3*D*S+20}" y2="40" stroke="var(--ink)" stroke-width="1.5"/>')
    for k in range(3):
        x = ox + k * D * S
        out.append(f'<line x1="{x}" y1="34" x2="{x}" y2="40" stroke="var(--ink)" stroke-width="1.5"/>')
    boxes = []
    for k in range(3):
        px, py = ox + k * D * S, 46
        def P(x, y):
            a, b = rot(x * S, y * S, t)
            return (px + a, py + b)
        pad = [P(-PAD, -ASC - PAD), P(W + PAD, -ASC - PAD), P(W + PAD, DESC + PAD), P(-PAD, DESC + PAD)]
        box = [P(0, -ASC), P(W, -ASC), P(W, DESC), P(0, DESC)]
        boxes.append(pad)
        pts = lambda q: " ".join(f"{a:.1f},{b:.1f}" for a, b in q)
        out.append(f'<polygon points="{pts(pad)}" fill="none" stroke="var(--muted)" stroke-dasharray="3 3"/>')
        out.append(f'<polygon points="{pts(box)}" fill="{"var(--blue)" if ok else "var(--orange)"}" fill-opacity="0.12" stroke="{"var(--blue)" if ok else "var(--orange)"}"/>')
        tx, ty = P(1, 0)
        out.append(f'<text x="{tx:.1f}" y="{ty:.1f}" transform="rotate({deg:.2f} {tx:.1f} {ty:.1f})" font-size="{11*S*0.9:.0f}" fill="var(--ink)" font-family="Inter, sans-serif">Laptops</text>')
    # d between the first two ticks
    out.append(f'<text x="{ox + D*S/2}" y="26" text-anchor="middle" font-size="15" font-family="Inter, sans-serif" fill="var(--ink)">d = {D} px</text>')
    # the distance across: from tick 2's pivot perpendicular to label 1's baseline
    p2 = (ox + D * S, 46)
    n = (-math.sin(t), math.cos(t))  # unit normal of label 1's baseline (pointing down-left)
    dist = D * S * math.sin(t)
    foot = (p2[0] - n[0] * (-dist) * -1, p2[1] - n[1] * (-dist) * -1)
    foot = (p2[0] + n[0] * -dist * -1, p2[1] + n[1] * -dist * -1)
    # foot of the perpendicular from p2 onto the line through (ox,46) along (cos t, sin t)
    ux, uy = math.cos(t), math.sin(t)
    vx, vy = p2[0] - ox, p2[1] - 46
    proj = vx * ux + vy * uy
    foot = (ox + proj * ux, 46 + proj * uy)
    out.append(f'<line x1="{p2[0]:.1f}" y1="{p2[1]:.1f}" x2="{foot[0]:.1f}" y2="{foot[1]:.1f}" stroke="var(--ink)" stroke-width="2"/>')
    mx, my = (p2[0] + foot[0]) / 2, (p2[1] + foot[1]) / 2
    out.append(f'<line x1="{mx:.1f}" y1="{my:.1f}" x2="{ox+3*D*S+40:.1f}" y2="250" stroke="var(--muted)" stroke-width="1"/>')
    out.append(f'<text x="{ox+3*D*S+44:.1f}" y="255" font-size="15" font-family="Inter, sans-serif" fill="var(--ink)">d sin &#952; = {D*math.sin(t):.1f} px</text>')
    out.append(f'<text x="{ox-20}" y="{310}" font-size="16" font-weight="600" font-family="Inter, sans-serif" fill="var(--ink)">{title}</text>')
    need = ASC + DESC + 2 * PAD
    out.append(f'<text x="{ox-20}" y="{334}" font-size="15" font-family="Inter, sans-serif" fill="var(--muted)">{"clears: " if ok else "overlaps: "}{D*math.sin(t):.1f} px {"&#8805;" if ok else "&lt;"} h + 2 = {need} px</text>')
    return "\n".join(out)


def svg():
    a = math.degrees(math.asin((ASC + DESC + 2 * PAD) / D))
    p = math.degrees(math.atan((ASC + DESC) / D))
    body = panel(40, a, f"asin((h + 2) / d) = {a:.1f}&#176;", True) + panel(560, p, f"Plotly: atan(h / d) = {p:.1f}&#176;", False)
    return f'<svg viewBox="0 0 1040 370" width="100%" role="img" aria-label="Three labels at 18.8 px spacing, turned to {a:.1f} degrees, where they clear, and to {p:.1f} degrees, where each overlaps the next.">{body}</svg>'


if __name__ == "__main__":
    open("/tmp/ffnote/diagram.html", "w").write("<html><body style='--ink:#222;--muted:#888;--blue:#1d4ed8;--orange:#c2410c'>" + svg() + "</body></html>")
