import json, hashlib
from pathlib import Path
import openpyxl
p=Path('tmp/CODEWILD_MC_CC_6_Week_Daily_UAT_Runbook.xlsx')
w=openpyxl.load_workbook(p,data_only=False)
out={'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'sheets':{}}
for s in w:
    out['sheets'][s.title]={'rows':s.max_row,'cols':s.max_column,'freeze':s.freeze_panes,'font':s['A3'].font.name,
      'widths':{k:v.width for k,v in s.column_dimensions.items()},
      'validations':[{'ranges':str(d.sqref),'formula':d.formula1} for d in s.data_validations.dataValidation],
      'rowsSample':[[{'cell':c.coordinate,'value':c.value} for c in row if c.value is not None] for row in s.iter_rows(min_row=1,max_row=min(s.max_row,7))]}
Path('tmp/phase18-artifact/source-inspection.json').write_text(json.dumps(out,default=str,indent=2))
print(json.dumps(out,default=str))
