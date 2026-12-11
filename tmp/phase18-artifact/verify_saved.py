import json, hashlib
from pathlib import Path
import openpyxl

source=Path('tmp/CODEWILD_MC_CC_6_Week_Daily_UAT_Runbook.xlsx')
output=Path('outputs/phase-18-01a26361/CODEWILD_Phase_18_UAT_Tracking.xlsx')
a=openpyxl.load_workbook(source,data_only=False)
b=openpyxl.load_workbook(output,data_only=False)
values=openpyxl.load_workbook(output,data_only=True)
allowed={
 'DASHBOARD':{'I4','K4','I5','K5',*[f'D{r}' for r in range(18,23)]},
 'CC DAILY':{'O6','R6','T6','O7','R7'},
 'CC GATES':{'G4','J4',*[f'G{r}' for r in range(8,43)]},
 'QA FOLLOWUPS':{f'{c}{r}' for c in 'FGH' for r in range(4,10)},
 'DAY PLAN':{f'{c}{r}' for c in 'IJKLM' for r in range(4,40)},
}
changed=[]; styles=[];features=[]
for s in a:
 t=b[s.title]
 for row in s:
  for c in row:
   n=t[c.coordinate]
   if c.coordinate not in allowed.get(s.title,set()):
    if c.value!=n.value and not(c.value is None and n.value==''):changed.append([s.title,c.coordinate,str(c.value)[:80],str(n.value)[:80]])
    # Native colors normalize alpha across exporters. Compare visible attributes.
    if c.value is not None and (c.font.name,c.font.sz,c.font.bold,c.alignment.horizontal,c.alignment.wrap_text,c.number_format)!=(n.font.name,n.font.sz,n.font.bold,n.alignment.horizontal,n.alignment.wrap_text,n.number_format):styles.append([s.title,c.coordinate])
 if not set(map(str,s.merged_cells.ranges)).issubset(set(map(str,t.merged_cells.ranges))):features.append([s.title,'lost merge'])
 if s.freeze_panes!=t.freeze_panes:features.append([s.title,'freeze panes',s.freeze_panes,t.freeze_panes])
 if s.auto_filter.ref!=t.auto_filter.ref:features.append([s.title,'filter',s.auto_filter.ref,t.auto_filter.ref])
 for dv in s.data_validations.dataValidation:
  if not any(str(x.sqref)==str(dv.sqref) and x.formula1==dv.formula1 and x.type==dv.type for x in t.data_validations.dataValidation):features.append([s.title,'validation',str(dv.sqref)])
 for cf in s.conditional_formatting:
  original=[(r.type,r.formula,r.operator) for r in s.conditional_formatting[cf]]
  current=next(([(r.type,r.formula,r.operator) for r in t.conditional_formatting[x]] for x in t.conditional_formatting if str(x.sqref)==str(cf.sqref)),[])
  if not all(r in current for r in original):features.append([s.title,'conditional formatting',str(cf.sqref)])
assert a.sheetnames==b.sheetnames[:9]
assert not changed,changed[:12]
assert not styles,styles[:12]
assert not features,features
assert b['TEAM GATES'].max_row==181
assert values['DASHBOARD']['D31'].value=='BLOCKED'
assert values['DASHBOARD']['D33'].value==175
assert values['DASHBOARD']['D39'].value==5
assert values['DASHBOARD']['D41'].value==7
assert values['DASHBOARD']['D42'].value=='Pending'
assert sum(1 for r in range(7,182) if b['TEAM GATES'][f'E{r}'].data_type=='f')==175
assert all(b['TEAM GATES'][f'G{r}'].value=='Not run' for r in range(7,182))
assert all(b['RUN CONTEXT'][f'C{r}'].value is None for r in range(5,10))
assert b['RUN CONTEXT']['C12'].value=='Pending'
assert all(b['RUN CONTEXT'][f'C{r}'].value is None for r in range(27,32))
assert all(values['RETEST LOG'][f'K{r}'].value=='Blocked' for r in range(13,21))
errors=[(s.title,c.coordinate,c.value) for s in values for row in s for c in row if c.data_type=='e']
assert not errors,errors[:10]
assert b.calculation.calcMode=='autoNoTable' and b.calculation.iterate and b.calculation.iterateCount==100 and b.calculation.iterateDelta==0.001
for name,last in [('RUN CONTEXT','D'),('RETEST LOG','K'),('TEAM GATES','L')]:
 s=b[name]
 assert s['B2'].font.sz==14 and s['B2'].font.name=='Aptos'
 for row in s.iter_rows(min_row=5):
  for c in row:
   if c.value is not None:assert c.font.sz==10 and c.font.name=='Aptos',(name,c.coordinate)
 assert s.page_setup.orientation=='landscape'
 assert s.page_margins.left==s.page_margins.right==s.page_margins.top==s.page_margins.bottom==0.25
assert hashlib.sha256(source.read_bytes()).hexdigest()=='d88e2653567b02e9f134231ce211900c6abff40462be587833a509492810d9a8'
evidence={'originalHashUnchanged':True,'preservedSourceSheets':9,'unintendedValueChanges':len(changed),'styleDifferences':len(styles),'featureLosses':len(features),
 'formulaErrors':len(errors),'teamDecisions':175,'overallStatus':'BLOCKED','externalChecksBlocked':7,'d05':'Pending','sourceWorkbookSHA256':hashlib.sha256(source.read_bytes()).hexdigest()}
Path('tmp/phase18-artifact/saved-verification.json').write_text(json.dumps(evidence,indent=2))
print(json.dumps(evidence))
