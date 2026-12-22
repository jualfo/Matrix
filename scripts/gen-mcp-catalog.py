#!/usr/bin/env python3
# Recorre src/lib/actions y escribe src/lib/mcp/action-catalog.ts para el puente MCP («action_run»).
# Uso: python3 scripts/gen-mcp-catalog.py  (desde la raíz del repo)
import re,json,glob,os
EXCLUDE={"legal-accept","cards","vault","two-factor","password-auth","onboarding","result","mail-draft","activity"}
EXCL_FN={"changePassword","revokeSessionById","createApiKey","createApiKeyFromBlock","uploadCertificate","saveCardData","connectGodaddy","connectHa","connectTwelve","addImapAccount","saveProjectFtp","saveLibraryEntry","openTerminal","signOutOtherSessions","finishOnboarding","syncDraft","quickAsk","setTheme","saveSettingsCenter","scanReceipt","createProjectWizard"}
READ={"fxRateFor","readBudget","loadCalendarRange","fsList","fsRead","readPanel","haTemplate","haLoadConfig","domainCertificate","verifyDomainRecords","testDgii","checkEcf","haCheckConfig","planPreview","breakdownTask","aiReleaseNotes"}
out=[]
def objkeys(src,i):
    depth=1;j=i
    while depth and j<len(src):
        if src[j] in '({[': depth+=1
        elif src[j] in ')}]': depth-=1
        j+=1
    body=src[i:j-1]; keys=[]; d=0; cur=''
    for ch in body:
        if ch in '({[': d+=1
        elif ch in ')}]': d-=1
        if ch==',' and d==0: keys.append(cur); cur=''
        else: cur+=ch
    keys.append(cur)
    r=[]
    for k in keys:
        mm=re.match(r'\s*(?:/\*.*?\*/\s*|//[^\n]*\n\s*)*["\']?([\w]+)["\']?\s*:',k,re.S)
        if mm: r.append(mm.group(1))
    return r
for f in sorted(glob.glob('src/lib/actions/*.ts')):
    mod=os.path.basename(f)[:-3]
    if mod in EXCLUDE: continue
    src=open(f).read()
    schemas={}
    for m in re.finditer(r'const (\w+)\s*=\s*z\s*\.\s*object\(\{', src):
        i=m.end(); depth=1; j=i
        while depth and j<len(src):
            if src[j] in '({[': depth+=1
            elif src[j] in ')}]': depth-=1
            j+=1
        body=src[i:j-1]
        # top-level keys
        schemas[m.group(1)]=objkeys(src,i)
    for m in re.finditer(r'^export async function (\w+)\(([^)]*(?:\([^)]*\)[^)]*)*)\)', src, re.M):
        name=m.group(1)
        pre=src[:m.start()].rstrip(); doc=''
        if pre.endswith('*/'):
            k=pre.rfind('/**'); doc=re.sub(r'\s*\n\s*\*\s?',' ',pre[k+3:-2]).strip(' *')
        if name in EXCL_FN: continue
        params=m.group(2)
        start=m.end(); nxt=re.search(r'^export ', src[start:], re.M); body=src[start:start+(nxt.start() if nxt else len(src))]; e=body.find('\n}\n'); body=body[:e] if e>0 else body
        pnames=[p.split(':')[0].strip().lstrip('_') for p in re.split(r',(?![^<{(\[]*[>})\]])',params) if p.strip()]
        ptypes=[ (p.split(':',1)[1].strip() if ':' in p else '') for p in re.split(r',(?![^<{(\[]*[>})\]])',params) if p.strip()]
        if 'FormData' in params:
            fields=set(re.findall(r'form\.get(?:All)?\("([\w\[\].-]+)"\)', body))
            for sm in re.finditer(r'(\w+)\.(?:safe)?[pP]arse\(\s*(?:\{[^)]*)?Object\.fromEntries\(form', body):
                fields |= set(schemas.get(sm.group(1),[]))
            for sn,ks in schemas.items():
                if re.search(r'\b'+sn+r'\b\s*(?:\.(?:safe)?[pP]arse|\.extend|\.partial|\.omit|\.pick)', body): fields |= set(ks)
            for km in re.finditer(r'z\s*\.\s*object\(\{', body):
                fields |= set(objkeys(body, km.end()))
            for km in re.finditer(r'\.extend\(\{', body):
                fields |= set(objkeys(body, km.end()))
            kind='prevForm' if len(pnames)==2 and pnames[1] and 'FormData' in ptypes[1] else 'form'
            out.append(dict(id=f"{mod}.{name}",mod=mod,fn=name,kind=kind,fields=sorted(fields),read=name in READ,doc=doc))
        else:
            out.append(dict(id=f"{mod}.{name}",mod=mod,fn=name,kind='args',params=[n.replace('?','').split('=')[0].strip() for n in pnames],types=[t[:160] for t in ptypes],read=name in READ,doc=doc))
HEAD='''// Generado por scripts/gen-mcp-catalog.py a partir de src/lib/actions. No editar a mano: vuelve a correr el script.
export type CatalogEntry = { id: string; mod: string; fn: string; kind: "form" | "prevForm" | "args"; read: boolean; doc: string; fields?: string[]; params?: string[]; types?: string[] };
export const ACTION_CATALOG: CatalogEntry[] = '''
open('src/lib/mcp/action-catalog.ts','w').write(HEAD+json.dumps(out,ensure_ascii=False,indent=1)+';\n')
print(len(out),'acciones')
