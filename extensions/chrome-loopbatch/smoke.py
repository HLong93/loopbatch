"""Run with Python Playwright and CHROME_EXE pointing to Chrome for Testing."""
import io
import os
import re
import tempfile
import wave
import zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

APP = Path(__file__).resolve().parent / 'app'
DEST = 'https://audiobpmcalculator.com/batch/'


def click_track(bpm, name):
    out = io.BytesIO()
    rate = 44100
    pcm = bytearray(8 * rate * 2)
    for beat in range(int(8 * bpm / 60)):
        start = round(rate * 60 * beat / bpm) * 2
        pcm[start:start+80] = b'\x00\x60' * 40
    with wave.open(out, 'wb') as wav:
        wav.setparams((1, 2, rate, 0, 'NONE', 'NONE'))
        wav.writeframes(pcm)
    return dict(name=name, mimeType='audio/wav', buffer=out.getvalue())


with tempfile.TemporaryDirectory() as profile, sync_playwright() as pw:
    ctx = pw.chromium.launch_persistent_context(profile, executable_path=os.environ['CHROME_EXE'],
        headless=True, args=[f'--disable-extensions-except={APP}', f'--load-extension={APP}'])
    print(ctx.new_cdp_session(ctx.pages[0]).send('Browser.getVersion')['product'])
    worker = next(iter(ctx.service_workers), None) or ctx.wait_for_event('serviceworker')
    url = worker.url.rsplit('/', 1)[0] + '/review.html'
    for case, bpm in enumerate([90, 120, 140, 140, 120], 1):
        page = ctx.new_page()
        traffic = []
        def record(req):
            if req.url.startswith(('http:', 'https:')):
                traffic.append(req.url)
        ctx.on('request', record)
        page.goto(url)
        file = page.locator('#file')
        if case == 5:
            file.set_input_files(dict(name='broken.wav', mimeType='audio/wav', buffer=b'bad'))
            expect(page.locator('#status')).to_contain_text('Could not decode')
        file.set_input_files(click_track(bpm, 'beat_70bpm.wav' if case == 4 else 'beat.wav'))
        expect(page.locator('#estimate')).to_be_visible()
        value = int(re.search(r'\d+', page.locator('#estimate').inner_text())[0])
        assert abs(value - bpm) <= 1
        if case == 4:
            expect(page.locator('#comparison')).to_contain_text('half time')
            page.get_by_text('Half · 70', exact=True).click()
        page.locator('#confirm').click()
        expect(page.locator('#result')).to_contain_text(f'Reviewed: {70 if case == 4 else value} BPM')
        ctx.remove_listener('request', record)
        assert not traffic, traffic
        with ctx.expect_page() as opened:
            page.locator('#batch').click()
        target = opened.value
        target.wait_for_url(DEST, wait_until='domcontentloaded')
        expect(target.locator('body')).to_contain_text(re.compile('ZIP', re.I))
        print(case, value, 'external requests before click:', len(traffic), target.url)
        if case == 5:
            target.wait_for_load_state('load')
            with target.expect_file_chooser() as chooser:
                target.get_by_role('button', name='Choose files').click()
            chooser.value.set_files([
                click_track(n, f'loop-{i}.wav') for i, n in enumerate([90, 120, 140])])
            target.get_by_role('button', name='Confirm all (3)').click()
            with target.expect_download() as download:
                target.get_by_role('button', name=re.compile('Download ZIP')).click()
            with zipfile.ZipFile(download.value.path()) as archive:
                assert archive.testzip() is None
                assert sum(n.lower().endswith('.wav') for n in archive.namelist()) == 3
                print('Free ZIP:', archive.namelist())
        target.close()
        page.close()
    ctx.close()
