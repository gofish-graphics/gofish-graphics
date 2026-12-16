import json, sys, itertools, collections
d = json.load(open(sys.argv[1]))
def row(k): return k.split(':')[0] if ':' in k else k
for s in d:
    for r in s['renders']:
        T = r['tries']
        name = s['path'].split('/')[-1]
        print('==', name, 'tries', len(T), 'literal', r['literalTries'])
        for t in T:
            cls = collections.Counter(tuple(sorted((row(a), row(b)))) for a, b in t['pairs'])
            print('  ', t['taken'], 'pass' if t['passes'] else 'FAIL', [round(x,1) for x in t['score']], 'ovf' if t['overflow'] else '', dict(cls), 'ms %.1f' % t['runMs'])
