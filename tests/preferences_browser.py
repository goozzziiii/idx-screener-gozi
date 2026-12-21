import json
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page()
    p.set_default_timeout(9000)
    p.goto('http://127.0.0.1:8789/')
    p.wait_for_function("window.goziShell && !!currentChartData")
    p.evaluate("""()=>{
      layouts.push(captureLayout('Desk'));
      preferences.write('symbolNotes',{TEST:{text:'DO-NOT-EXPORT'}});
      preferences.write('indicatorSets2',[{name:'Study',config:indConfig,order:activeLayers()}]);
      goziShell.navigate('settings');
    }""")
    p.evaluate("validatePreferences(preferenceFile())")
    with p.expect_download() as download:
        p.get_by_text('Export settings').click()
    path=download.value.path()
    assert 'DO-NOT-EXPORT' not in path.read_text()
    data=json.loads(path.read_text())
    assert data['layouts2'][0]['name']=='Desk'
    data['journalLite']=[]
    p.get_by_label('Restore settings').set_input_files(dict(name='bad.json',mimeType='application/json',buffer=json.dumps(data).encode()))
    p.get_by_text('Nothing restored.',exact=False).wait_for()
    p.once('dialog',lambda d:d.accept())
    with p.expect_navigation():
        p.get_by_label('Restore settings').set_input_files(path)
    p.wait_for_function("window.goziShell && !!currentChartData")
    assert p.evaluate("layouts[0].name==='Desk' && preferences.read('symbolNotes').TEST.text==='DO-NOT-EXPORT'")
    download.value.delete()
    b.close()
