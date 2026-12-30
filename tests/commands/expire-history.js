// Use the repository's disposable test session only.
if (str(env('COPYQ_SESSION')) !== 'command-tests' || size() !== 0)
    throw new Error('Expected an empty command-tests session')

const stamp = 'application/x-copyq-user-retention-ms'
const pin = 'application/x-copyq-item-pinned'
const history = str(config('clipboard_tab'))
const hour = 3600000
const now = 1700000000000
const originalNow = Date.now
Date.now = () => now

function put(label, age, formats) {
    const item = formats || {}
    item['application/x-copyq-test-label'] = label
    if (age !== undefined) item[stamp] = String(now - age * hour)
    write(0, [item])
}

function labels() {
    const names = []
    for (let i = 0; i < size(); ++i) names.push(str(read('application/x-copyq-test-label', i)))
    names.sort((a, b) => a.localeCompare(b))
    return names.join(',')
}

try {
    put('old', 72, {'text/plain': 'old'})
    put('recent', 71, {'text/plain': 'recent'})
    put('image', 24, {'image/png': 'sample'})
    put('mixed', 25, {'text/plain': 'table', 'image/png': 'sample'})
    put('charset', 25, {'text/plain;charset=utf-8': 'table', 'image/png': 'sample'})
    put('mixed-old', 72, {'text/plain': 'old table', 'image/png': 'sample'})
    put('other', 100, {'application/octet-stream': 'data'})
    put('legacy', undefined, {'text/plain': 'undated'})
    put('invalid', undefined, {'text/plain': 'bad', [stamp]: 'bad'})
    put('future', -1, {'text/plain': 'future'})
    put('pinned', 100, {'text/plain': 'pin', [pin]: '1'})

    const before = labels()
    tab('Other')
    put('outside', 100, {'text/plain': 'keep me'})
    test.assertEquals('Would remove: 3, undated: 1, invalid or future: 2', expireHistory())
    tab(history)
    test.assertEquals(before, labels())
    tab('Other')
    let rejected = false
    try { expireHistory('typo') } catch (e) { rejected = true }
    test.assertTrue(rejected)
    test.assertEquals('Started: 1', expireHistory('start'))
    test.assertEquals('Started: 0', expireHistory('start'))
    test.assertEquals('Would remove: 3, undated: 0, invalid or future: 2', expireHistory('preview'))
    test.assertEquals('Removed: 3', expireHistory('apply'))
    test.assertEquals('keep me', str(read(0)))
    tab(history)
    test.assertEquals('charset,future,invalid,legacy,mixed,other,pinned,recent', labels())
    test.assertEquals('Removed: 0', expireHistory('apply'))
} finally {
    Date.now = originalNow
}
test.assertEquals(8, size())

// Check the automatic command binding and call its implementation directly.
const recorder = commands().find(c => c.name === 'Record History Time')
test.assertTrue(recorder.automatic)
test.assertEquals('copyq: recordHistoryTime()', recorder.cmd.replace(/\s+/g, ' ').trim())
recordHistoryTime()
test.assertTrue(Number(str(data(stamp))) > 0)

const key = 'expire_history_options'
const saved = settings(key)
try {
    test.assertFalse(retentionOptions().enabled)
    settings(key, JSON.stringify({text:6, image:3, interval:1, enabled:false}))
    retentionSweep()
    test.assertEquals(8, size(), 'disabled cleanup')
    settings(key, '{')
    let invalid = false
    try { retentionSweep() } catch (e) { invalid = true }
    test.assertTrue(invalid)
    test.assertEquals(8, size(), 'invalid configuration must not delete')
} finally {
    settings(key, saved || '')
}
