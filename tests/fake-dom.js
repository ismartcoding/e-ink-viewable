// Minimal fake DOM for driving src/engine.js without a browser.
// Elements are plain objects recording every style write into a shared log.

function createRecorder() {
    const log = []
    const recorder = {
        log,
        reads: () => log.filter(e => e[0] === 'read'),
        writes: () => log.filter(e => e[0] === 'write'),
        // final inline state: writes applied in order, removals clearing keys
        props: el => {
            const out = {}
            for (const e of log) {
                if (e[1] !== el) continue
                if (e[0] === 'write') out[e[2]] = e[3]
                else if (e[0] === 'remove') delete out[e[2]]
            }
            return out
        },
        removals: () => log.filter(e => e[0] === 'remove'),
        // opts: { parent, contentEditable, ownerSvg, shadowRoot,
        //         pseudo: {'::before': {...}, '::after': {...}} }
        el(tag, opts = {}) {
            const inline = new Map()
            const el = {
                nodeType: 1,
                tagName: tag.toUpperCase(),
                parentElement: opts.parent || null,
                ownerSVGElement: opts.ownerSvg || null,
                isContentEditable: !!opts.contentEditable,
                style: {
                    getPropertyValue(prop) { return inline.get(prop)?.value || '' },
                    getPropertyPriority(prop) { return inline.get(prop)?.priority || '' },
                    setProperty(prop, value, priority = '') {
                        inline.set(prop, { value, priority })
                        log.push(['write', el, prop, value])
                    },
                    removeProperty(prop) {
                        inline.delete(prop)
                        log.push(['remove', el, prop])
                    }
                },
                attrs: {},
                setAttribute(name, value) {
                    el.attrs[name] = value
                },
                getAttribute(name) {
                    return el.attrs[name] !== undefined ? el.attrs[name] : null
                }
            }
            if (opts.pseudo) el._pseudo = opts.pseudo
            if (opts.shadowRoot) el.shadowRoot = opts.shadowRoot
            return el
        }
    }
    return recorder
}

// Computed-style lookup: element styles via the element, pseudo styles via
// opts.pseudo. Every lookup is recorded so tests can assert read ordering.
function createStyles(recorder, table) {
    return (el, pseudo) => {
        recorder.log.push(['read', el, pseudo || ''])
        if (pseudo) return (el._pseudo && el._pseudo[pseudo]) || {}
        return table.get(el) || {}
    }
}

// A tree root: engine.enqueueTree walks querySelectorAll('*').
function makeRoot(el, descendants) {
    el.querySelectorAll = () => descendants
    return el
}

// Scheduler the tests drive by hand: each frame callback lands in `frames`.
function createScheduler() {
    const frames = []
    return {
        frames,
        schedule: callback => frames.push(callback),
        runFrame() {
            const callback = frames.shift()
            if (callback) callback()
            return !!callback
        },
        runAll() {
            while (this.runFrame()) { /* drain */ }
        }
    }
}

module.exports = { createRecorder, createStyles, makeRoot, createScheduler }
