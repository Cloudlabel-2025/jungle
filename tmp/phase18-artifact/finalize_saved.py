import os, sys, runpy, zipfile, shutil
from pathlib import Path
from xml.etree import ElementTree as ET

# The bundled formatter calls POSIX fchmod; preserve Windows ACLs unchanged.
if not hasattr(os,'fchmod'): os.fchmod=lambda fd,mode: None
p=Path('outputs/phase-18-01a26361/CODEWILD_Phase_18_UAT_Tracking.xlsx').resolve()
sys.argv=['set_default_font.py',str(p),'--calculation-only']
runpy.run_path('C:/Users/sakth/.codex/plugins/cache/openai-primary-runtime/spreadsheets/26.1209.12334/skills/spreadsheets/container_tools/set_default_font.py',run_name='__main__')

# Page setup is an XLSX native feature; scope it to the three added sheets.
ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
ET.register_namespace('',ns)
with zipfile.ZipFile(p) as z: parts={i.filename:(i,z.read(i.filename)) for i in z.infolist()}
evidence=p.parent/'evidence'
evidence.mkdir(exist_ok=True)
for source in ['tmp/phase-eighteen-retests.log','tmp/phase-eighteen-evidence/W1-06-setup.html','tmp/phase18-artifact/build-evidence.json']:
 shutil.copyfile(source,evidence/Path(source).name)
for name in ['xl/worksheets/sheet10.xml','xl/worksheets/sheet11.xml','xl/worksheets/sheet12.xml']:
 root=ET.fromstring(parts[name][1])
 margins=root.find('{'+ns+'}pageMargins')
 if margins is None:
  margins=ET.Element('{'+ns+'}pageMargins')
  successor=root.find('{'+ns+'}pageSetup')
  root.insert(list(root).index(successor) if successor is not None else len(root),margins)
 margins.attrib.update({'left':'0.25','right':'0.25','top':'0.25','bottom':'0.25','header':'0.1','footer':'0.1'})
 setup=root.find('{'+ns+'}pageSetup')
 if setup is None:
  setup=ET.Element('{'+ns+'}pageSetup')
  root.insert(list(root).index(margins)+1,setup)
 setup.set('orientation','landscape')
 parts[name]=(parts[name][0],ET.tostring(root,encoding='utf-8',xml_declaration=True))

# Native file and in-workbook hyperlinks, inserted before page layout elements.
rel_ns='http://schemas.openxmlformats.org/package/2006/relationships'
office_ns='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
ET.register_namespace('r',office_ns)
link_sets={
 6:[(f'H{r}',None,f"'RETEST LOG'!B{r+3}") for r in range(4,10)],
 10:[('C23','../../docs/programme-policy/policy-specification.md',None),('C24','../../docs/programme-policy/phase-seventeen.md',None),('C25','../../docs/programme-policy/phase-eighteen.md',None)],
 11:[(f'G{r}','evidence/phase-eighteen-retests.log',None) for r in [7,8,10,11,12]],
}
for index,links in link_sets.items():
 name=f'xl/worksheets/sheet{index}.xml'
 root=ET.fromstring(parts[name][1]); old=root.find('{'+ns+'}hyperlinks')
 if old is not None:root.remove(old)
 container=ET.Element('{'+ns+'}hyperlinks')
 successors=['printOptions','pageMargins','pageSetup','headerFooter','rowBreaks','colBreaks','drawing','extLst']
 successor=next((child for child in root if child.tag.split('}')[-1] in successors),None)
 root.insert(list(root).index(successor) if successor is not None else len(root),container)
 relationships=ET.Element('{'+rel_ns+'}Relationships')
 for n,(cell,target,location) in enumerate(links,1):
  attributes={'ref':cell}
  if target:
   identifier=f'phase18link{n}'
   attributes['{'+office_ns+'}id']=identifier
   ET.SubElement(relationships,'{'+rel_ns+'}Relationship',{'Id':identifier,'Type':office_ns+'/hyperlink','Target':target,'TargetMode':'External'})
   assert (p.parent/target).exists(),target
  else:attributes['location']=location
  ET.SubElement(container,'{'+ns+'}hyperlink',attributes)
 parts[name]=(parts[name][0],ET.tostring(root,encoding='utf-8',xml_declaration=True))
 if any(target for _,target,_ in links):
  rel_name=f'xl/worksheets/_rels/sheet{index}.xml.rels'
  info=parts[rel_name][0] if rel_name in parts else zipfile.ZipInfo(rel_name)
  parts[rel_name]=(info,ET.tostring(relationships,encoding='utf-8',xml_declaration=True))
temporary=p.with_suffix('.finalizing.xlsx')
with zipfile.ZipFile(temporary,'w',compression=zipfile.ZIP_DEFLATED) as z:
 for name,(info,data) in parts.items(): z.writestr(info,data)
os.replace(temporary,p)
print('Finalized calculation settings and new-sheet print layout')
