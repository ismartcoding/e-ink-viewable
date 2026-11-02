const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const C = require('../src/color.js')
const Engine = require('../src/engine.js')
const { createRecorder, createScheduler } = require('./fake-dom.js')

test('Comfort wiring releases hover and focus paints when the pointer or focus leaves', async () => {
    const recorder = createRecorder()
    const scheduler = createScheduler()
    const item = recorder.el('button')
    const root = recorder.el('html')
    root.querySelectorAll = () => [item]
    root.appendChild = () => {}
    const listeners = new Map()
    let active = false
    const context = vm.createContext({
        Toggle: { createToggleService: () => ({ getEnabled: async () => true, getSiteMode: async () => 'auto' }) },
        EinkColor: C,
        EinkEngine: Engine,
        chrome: { storage: { local: {} }, runtime: { onMessage: { addListener() {} } } },
        MutationObserver: class { observe() {} },
        document: {
            readyState: 'complete', documentElement: root,
            createElement: () => ({ append() {} }),
            addEventListener: (event, callback) => listeners.set(event, callback)
        },
        window: {
            location: { href: 'https://example.test/menu' },
            requestAnimationFrame: scheduler.schedule,
            setTimeout: () => {}, clearTimeout() {},
            getComputedStyle: (el, pseudo) => {
                if (pseudo || el !== item) return {}
                recorder.log.push(['read', el, ''])
                return {
                    backgroundImage: 'none',
                    backgroundColor: el.style.getPropertyValue('background-color') || (active ? 'rgb(20, 20, 20)' : 'rgba(0, 0, 0, 0)'),
                    color: el.style.getPropertyValue('color') || (active ? 'rgb(255, 255, 255)' : 'rgb(100, 100, 100)')
                }
            }
        }
    })
    vm.runInContext(fs.readFileSync(require.resolve('../src/inject.js'), 'utf8'), context)
    await new Promise(resolve => setImmediate(resolve))
    scheduler.runAll()
    for (const [enter, leave] of [['mouseover', 'mouseout'], ['focusin', 'focusout']]) {
        active = true
        listeners.get(enter)({ target: item })
        assert.equal(item.style.getPropertyValue('background-color'), '#fff')
        active = false
        assert.equal(typeof listeners.get(leave), 'function', leave)
        listeners.get(leave)({ target: item })
        assert.equal(item.style.getPropertyValue('background-color'), '')
        assert.equal(item.style.getPropertyValue('color'), '')
    }
})
