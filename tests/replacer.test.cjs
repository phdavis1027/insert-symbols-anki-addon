const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function checkReplacement({ reviewer }) {
    const listeners = { keydown: [], keyup: [], mousedown: [], input: [] };
    const textNode = { textContent: '' };
    const selection = { isCollapsed: true, focusNode: textNode, focusOffset: 0 };
    const document = {
        getRootNode() { return this; },
        addEventListener(type, listener) { listeners[type].push(listener); },
        getSelection() { return selection; },
        execCommand(command, _showUi, value) {
            if (command === 'delete') {
                textNode.textContent = textNode.textContent.slice(0, selection.focusOffset - 1)
                    + textNode.textContent.slice(selection.focusOffset);
                selection.focusOffset--;
            } else if (command === 'insertText') {
                textNode.textContent = textNode.textContent.slice(0, selection.focusOffset)
                    + value + textNode.textContent.slice(selection.focusOffset);
                selection.focusOffset += value.length;
            }
        },
    };
    const editable = { handlers: {}, closest(selector) {
        return selector === '.rich-text-editable [contenteditable]' ? this : null;
    } };
    let activeReviewFields = [];
    const context = { document, setTimeout(callback) { callback(); }, $(selector) {
        assert.equal(selector, '[contenteditable]');
        return {
            off(type) { for (const field of activeReviewFields) delete field.handlers[type]; return this; },
            keydown(handler) { for (const field of activeReviewFields) field.handlers.keydown = handler; return this; },
            keyup(handler) { for (const field of activeReviewFields) field.handlers.keyup = handler; return this; },
        };
    } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/replacer.js'), 'utf8'), context);
    context.insert_symbols.setMatchList(JSON.stringify([{ key: ':emptyset:', val: '∅', f: 1 }]));
    if (reviewer) {
        context.insert_symbols.setupReviewerKeyEvents();
        context.insert_symbols.setupReviewerKeyEvents();
        assert.equal(listeners.mousedown.length, 1);
        activeReviewFields = [editable];
        listeners.mousedown[0]({ ctrlKey: true });
        assert.equal(typeof editable.handlers.keyup, 'function');
    } else {
        context.insert_symbols.setupEditorKeyEvents();
    }

    // The editable field appears after initialization, as it does on review cards.
    for (const character of ':emptyset:') {
        textNode.textContent += character;
        selection.focusOffset++;
        for (const listener of reviewer ? [editable.handlers.keydown] : listeners.keydown) {
            listener({ target: editable, currentTarget: document, which: character.charCodeAt(0), ctrlKey: false });
        }
        for (const listener of reviewer ? [editable.handlers.keyup] : listeners.keyup) {
            listener({ target: editable, currentTarget: document });
        }
    }

    assert.equal(textNode.textContent, '∅');
}

test('replaces a symbol in a note editor field', () => checkReplacement({ reviewer: false }));
test('replaces a symbol in a reviewer field created later', () => checkReplacement({ reviewer: true }));

test('replaces a symbol in the type-the-answer input', () => {
    const listeners = {};
    const document = {
        addEventListener(type, listener) { listeners[type] = listener; },
    };
    const context = { document, $() { return { off() { return this; }, keydown() { return this; }, keyup() { return this; } }; } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/replacer.js'), 'utf8'), context);
    context.insert_symbols.setMatchList(JSON.stringify([{ key: ':emptyset:', val: '∅', f: 1 }]));
    context.insert_symbols.setupReviewerKeyEvents();
    const input = {
        id: 'typeans', value: '', selectionStart: 0,
        setRangeText(value, start, end) {
            this.value = this.value.slice(0, start) + value + this.value.slice(end);
            this.selectionStart = start + value.length;
        },
    };
    for (const character of ':emptyset:') {
        input.value += character;
        input.selectionStart++;
        listeners.input({ target: input });
    }
    assert.equal(input.value, '∅');
});
