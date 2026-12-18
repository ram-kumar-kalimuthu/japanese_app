"""Scope a stylesheet to html[data-skin=<name>] without changing any selector's specificity, so the cascade against app.css
stays exactly as it was: ':root…' compounds get :where([data-skin=x]) appended; every other selector gets
':where(:root[data-skin=x]) ' in front. @keyframes and @font-face are left alone; @media/@supports blocks are walked."""
import re, sys

def split_top(s, ch=','):
    out, depth, cur = [], 0, ''
    for c in s:
        if c in '([': depth += 1
        elif c in ')]': depth -= 1
        if c == ch and depth == 0: out.append(cur); cur = ''
        else: cur += c
    out.append(cur); return out

def scope_sel(sel, k):
    s = sel.strip()
    if not s: return sel
    if s.startswith(':root'):
        # end of the first compound selector: first top-level space or combinator
        depth = 0
        for i, c in enumerate(s):
            if c in '([': depth += 1
            elif c in ')]': depth -= 1
            elif depth == 0 and c in ' >+~': break
        else: i = len(s)
        head, rest = s[:i], s[i:]
        m = re.search(r'::?(before|after)$', head)
        if m: head, pe = head[:m.start()], head[m.start():]
        else: pe = ''
        return f'{head}:where([data-skin={k}]){pe}{rest}'
    return f':where(:root[data-skin={k}]) {s}'

def scope(css, k):
    out, i, n = [], 0, len(css)
    while i < n:
        if css.startswith('/*', i):
            j = css.index('*/', i) + 2; out.append(css[i:j]); i = j; continue
        if css[i].isspace():
            out.append(css[i]); i += 1; continue
        j = css.index('{', i); head = css[i:j]
        # find the matching close brace
        depth, m = 0, j
        while True:
            if css[m] == '{': depth += 1
            elif css[m] == '}':
                depth -= 1
                if depth == 0: break
            m += 1
        body = css[j + 1:m]
        h = head.strip()
        if h.startswith('@keyframes') or h.startswith('@font-face'):
            out.append(head + '{' + body + '}')
        elif h.startswith('@media') or h.startswith('@supports'):
            out.append(head + '{' + scope(body, k) + '}')
        else:
            out.append(','.join(scope_sel(x, k) for x in split_top(head)) + '{' + body + '}')
        i = m + 1
    return ''.join(out)

if __name__ == '__main__':
    src, k = sys.argv[1], sys.argv[2]
    css = open(src).read()
    print(scope(css, k), end='')
