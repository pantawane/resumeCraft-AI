"""Day 7 local Chrome smoke test with isolated MongoDB and synthetic data."""
import contextlib
import os
import secrets
import socket
import subprocess as sp
import tempfile
import time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import pymupdf

if not __debug__:
    raise RuntimeError('Assertions must be enabled')


def main():
    env = {
        **os.environ,
        'JWT_SECRET': secrets.token_hex(32), 'NODE_ENV': 'development',
        'ENABLE_PROVIDERS': 'false', 'PORT': '5000',
        'MONGODB_URI': 'mongodb://127.0.0.1:27182/resumecraft_v2_dev',
        'VERCEL': '0', 'VERCEL_ENV': 'development',
    }
    for port in [27182, 5000, 5173, 8014]:
        with socket.socket() as s:
            s.bind(('127.0.0.1', port))
    with tempfile.TemporaryDirectory() as folder, contextlib.ExitStack() as stack:

        def start(args, cwd, port):
            proc = sp.Popen(args, cwd=cwd, env=env, creationflags=sp.CREATE_NO_WINDOW, stdout=sp.DEVNULL)
            stack.callback(proc.wait)
            stack.callback(proc.terminate)
            for _ in range(180):
                assert proc.poll() is None
                with socket.socket() as s:
                    if s.connect_ex(('127.0.0.1', port)) == 0:
                        return
                time.sleep(0.2)
            raise TimeoutError(port)
        start(['mongod', '--port', '27182', '--bind_ip', '127.0.0.1', '--dbpath', folder], '.', 27182)
        python = str(Path('matching/.venv/Scripts/python.exe').resolve())
        start([python, '-B', '-m', 'uvicorn', 'app:app',
               '--host', '127.0.0.1', '--port', '8014', '--log-level', 'error'], 'matching', 8014)
        start(['node', 'dist/server.js'], 'server', 5000)
        start(['node', 'node_modules/vite/bin/vite.js'], 'client', 5173)
        root = 'http://127.0.0.1:5173'
        api = 'http://127.0.0.1:5000/api/'
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel='chrome', headless=True)
            context = browser.new_context(viewport=dict(width=1440, height=990))
            context.route('**/*', lambda r: r.continue_() if r.request.url.startswith((root + '/', api, 'blob:', 'data:')) else r.abort())
            check_journey(browser, context, root, api)


def check_journey(browser, context, root, api):
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def screenshot(name):
        if os.getenv('RC_SCREENSHOTS'):
            page.screenshot(path=Path(os.environ['RC_SCREENSHOTS']) / (name + '.png'))

    page.goto(root)
    expect(page.get_by_role('heading', level=1)).to_be_visible()
    screenshot('home')
    page.set_viewport_size(dict(width=375, height=812))
    page.emulate_media(color_scheme='dark')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.get_by_role('link', name='Get started').click()
    expect(button('Sign up')).to_be_visible()
    assert page.locator('.public-site').evaluate('el => getComputedStyle(el).colorScheme') == 'dark'
    page.locator('input[name=name]').focus()
    page.keyboard.press('Shift+Tab')
    assert page.evaluate("document.activeElement.tagName == 'A'")
    screenshot('signup')
    page.set_viewport_size(dict(width=1440, height=990))
    page.emulate_media(color_scheme='light')
    for k, v in [('Name', 'Riley Chen'), ('Email id', 'test@example.org'), ('Password', 'test-example-2026')]:
        page.get_by_placeholder(k).fill(v)
    button('Sign up').click()
    expect(button('Create Resume')).to_be_visible(timeout=20000)
    page.evaluate('localStorage.clear()')

    page.goto(root + '/app')
    page.get_by_placeholder('Email id').fill('test@example.org')
    page.get_by_placeholder('Password').fill('test-example-2026')
    button('Login').click()
    expect(button('Create Resume')).to_be_visible(timeout=20000)
    print('PASS register and login')

    headers = {'Authorization': 'Bearer ' + page.evaluate("localStorage.getItem('token')")}
    original_id = context.request.post(api + 'resumes/create', headers=headers, data={'title': 'Frontend Developer'}).json()['resume']['_id']
    data = dict(
        personal_info=dict(full_name='Riley Chen', email='riley@example.org', profession='Frontend developer',
                           coding_profile='https://example.org/code'),
        professional_summary='Frontend developer building accessible applications for small teams.',
        skills=['Frontend: React, TypeScript, CSS', 'Tools: Git, Playwright'],
        project=[dict(name='Team Calendar',
                      description='Built a React calendar with keyboard navigation and accessible event forms.',
                      tests_url='https://example.org/tests', demo='https://example.org/demo',
                      repository='https://example.org/repo')],
        education=[dict(institution='Example College', degree='B.Tech')],
    )
    assert context.request.put(api + 'resumes/update', headers=headers, data={'resumeId': original_id, 'resumeData': data}).ok
    other = context.request.post(api + 'resumes/create', headers=headers, data={'title': 'Database developer'}).json()['resume']['_id']
    assert context.request.put(api + 'resumes/update', headers=headers, data={'resumeId': other, 'resumeData': {'skills': ['SQL']}}).ok

    page.goto(root + '/app/profile')
    with pymupdf.open() as pdf:
        pdf.new_page().insert_text((50, 70), 'Riley Chen\nSummary\nFrontend developer building accessible tools and reusable forms for small software teams.\nExperience with clean application design.\nTechnical Skills\nDocker')
        page.locator('#sources').set_input_files([dict(name='sample.pdf', mimeType='application/pdf', buffer=pdf.tobytes())])
    page.set_default_timeout(15000)
    page.get_by_label('Status for Docker').select_option('verified', timeout=15000)
    with page.expect_response(lambda r: r.url.endswith('/profile') and r.request.method == 'PUT') as save:
        button('Save profile').click()
    assert save.value.ok
    expect(page.get_by_role('link', name='Edit sample', exact=True)).to_be_visible()
    button('Create missing drafts').click()
    expect(page.get_by_text('0 created · 1 existing')).to_be_visible()
    print('PASS import, verify and repeat draft creation')

    page.goto(root + '/app/ats-score')
    expect(button('Rank resumes')).to_be_visible()
    page.locator('.match-controls select').select_option(original_id)
    button('Analyze resumes').click()
    expect(page.get_by_text('Structured resume health')).to_be_visible(timeout=65000)
    button('Rank resumes').click()
    page.get_by_role('checkbox', name='sample', exact=True).uncheck()
    jd = 'Required: React.js, TypeScript and Docker.\nResponsibilities: Build reliable APIs and deliver accessible web applications.\nPreferred: PostgreSQL and AWS.'
    page.get_by_label('Job description').fill(jd)
    with page.expect_response(lambda r: r.url.endswith('/matching/analyze') and r.request.method == 'POST', timeout=70000) as rank:
        button('Analyze resumes').click()
    reports = rank.value.json()['reports']
    assert len(reports) == 2 and reports[0]['id'] == original_id
    expect(page.locator('.match-total')).to_be_visible()
    screenshot('match')
    button('Optimize with evidence').click()
    expect(button('Apply all verified')).to_be_enabled(timeout=60000)
    button('Apply all verified').click()
    expect(button('Save private copy')).to_be_enabled(timeout=60000)
    with page.expect_response(lambda r: r.url.endswith('/optimizer') and r.request.method == 'POST', timeout=60000) as result:
        button('Save private copy').click()
    expect(page.get_by_text('Open saved resume')).to_be_visible()
    saved = result.value.json()
    optimized_id = saved['preview']['_id']
    assert optimized_id != original_id and 'Docker' in str(saved['preview']['skills'])
    score = saved['comparison']['reports'][1]['score']
    check = context.request.post(api + 'matching/analyze', headers=headers, data=dict(mode='match', resumeIds=[optimized_id], description=jd))
    assert check.json()['reports'][0]['score'] == score
    assert context.request.get(api + 'resumes/public/' + optimized_id).status == 404
    comparison = context.request.post(api + 'matching/analyze', headers=headers, data={
        'mode': 'compare', 'resumeIds': [original_id, optimized_id], 'description': jd,
    })
    assert [item['score'] for item in comparison.json()['reports']] == [reports[0]['score'], score]
    print('PASS rank and rescore', reports[0]['score'], score)
    screenshot('optimizer')

    page.get_by_role('link', name='Prepare application').click()
    expect(page.get_by_label('Resume version')).to_have_value(optimized_id)
    expect(page.get_by_label('Job description')).to_have_value(jd)
    for label, value in [('Company', 'Example Labs'), ('Role', 'Frontend Engineer')]:
        page.get_by_label(label, exact=True).fill(value)
    button('Draft cover letter').click()
    value = page.get_by_label('Edit cover letter').input_value()

    def download(link):
        with page.expect_download() as event:
            link.click()
        return event.value.path().read_bytes()
    assert download(button('Download text')).decode() == value and 'Riley Chen' in value
    screenshot('letter')

    # A failed history request must leave the handoff intact for an in-place retry.
    page.route('**/api/jobs/all', lambda route: route.fulfill(status=503, json={'message': 'Try again'}), times=1)
    button('Review in tracker').click()
    button('Retry loading applications').click()
    expect(page.get_by_role('textbox', name='Cover letter', exact=True)).to_have_value(value)
    button('Save application').click()
    stage = page.get_by_label('Stage for Example Labs')
    expect(stage).to_have_value('prepared')
    with page.expect_response(lambda r: r.url.endswith('/jobs/update') and r.request.method == 'PUT') as update:
        stage.select_option('applied')
    assert update.value.ok
    assert update.value.request.post_data_json["__v"] == 0
    page.reload()
    expect(stage).to_have_value('applied')
    row = context.request.get(api + 'jobs/all', headers=headers).json()['jobs'][0]
    assert (row['originalResumeId'], row['optimizedResumeId'], row['matchScore'], row['coverLetter'], row['description']) == (original_id, optimized_id, score, value.strip(), jd)
    screenshot('tracker')
    page.set_viewport_size(dict(width=375, height=820))
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    button('Details').click()
    page.get_by_label('Job description').fill('Changed job')
    button('Save application').click()
    expect(page.get_by_text('Match ' + str(score) + '/100')).to_have_count(0)
    expect(button('Details')).to_be_visible()
    assert context.request.get(api + 'jobs/all', headers=headers).json()['jobs'][0]['matchScore'] is None
    print('PASS tracker, cover letter, edit, mobile')
    page.set_viewport_size(dict(width=1440, height=990))

    page.goto(root + '/app/builder/' + optimized_id)
    expect(button('Close TecnoAI preview')).to_be_visible()
    page.wait_for_function("document.querySelector('.tecno-export img')?.naturalWidth>1000", timeout=60000)
    screenshot('export')
    with pymupdf.open(stream=download(page.get_by_text('Download PDF', exact=True)), filetype='pdf') as pdf:
        assert len(pdf) == 1 and 'Docker' in pdf[0].get_text() and (len(pdf[0].get_links()) == 5)
    assert b'Docker' in download(page.get_by_text('Download LaTeX', exact=True))
    for shared in (True, False):
        assert context.request.put(api + 'resumes/update', headers=headers, data={'resumeId': original_id, 'resumeData': {'public': shared}}).ok
        assert context.request.get(api + 'resumes/public/' + original_id).status == (200 if shared else 404)

        page.goto(root + '/view/' + original_id)
        expect(page.get_by_text('Riley Chen' if shared else 'Resume not found', exact=True)).to_be_visible()

    page.goto(root + '/app/ats-score?mode=automatic')
    page.get_by_label('Job description').fill(jd)
    with page.expect_response(lambda r: r.url.endswith('/optimizer/automatic') and r.request.method == 'POST', timeout=120000) as auto:
        button('Rank, tailor & save').click()
    assert auto.value.status == 201
    version = auto.value.json()
    assert optimized_id not in [row['id'] for row in version['ranking']['reports']]
    assert version['comparison']['reports'][1]['score'] >= version['ranking']['reports'][0]['score']
    expect(page.get_by_role('link', name='Edit TecnoAI version')).to_have_attribute('href', '/app/builder/' + version['saved']['_id'])
    button('Rank, tailor & save').click()
    expect(page.get_by_text('Existing version found')).to_be_visible(timeout=60000)
    expect(page.get_by_text('Compare score factors', exact=True)).to_be_visible()
    print('PASS private automatic tailoring and retry')

    page.goto(root + '/app')
    page.get_by_label('Job description').fill('https://example.org/job')
    button('Track job').click()
    expect(page.get_by_role('textbox', name='Job URL')).to_have_value('https://example.org/job')
    page.keyboard.press('Escape')
    button('Use dark mode').click()
    expect(page.locator('.rc-shell')).to_have_attribute('data-theme', 'dark')
    page.once('dialog', lambda dialog: dialog.accept())
    button('Delete').click()
    expect(button('Details')).to_have_count(0)
    button('Logout').click()
    expect(page.get_by_role('link', name='Log in')).to_be_visible()
    print('PASS share, revoke, quick URL, dark mode, delete, logout')
    assert not errors, errors
    print('PASS TecnoAI one page, links and downloads')
    browser.close()


if __name__ == '__main__':
    main()
