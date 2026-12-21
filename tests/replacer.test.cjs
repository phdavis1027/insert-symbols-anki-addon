const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function checkReplacement({ reviewer }) {
    const listeners = { keydown: [], keyup: [] };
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
    const context = { document };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/replacer.js'), 'utf8'), context);
    context.insert_symbols.setMatchList(JSON.stringify([{ key: ':emptyset:', val: '∅', f: 1 }]));
    if (reviewer) {
        context.insert_symbols.setupReviewerKeyEvents();
        context.insert_symbols.setupReviewerKeyEvents();
        assert.equal(listeners.keyup.length, 1);
    }

    // The editable field appears after initialization, as it does on review cards.
    const editable = { closest(selector) {
        return selector === (reviewer ? '[contenteditable]' : '.rich-text-editable [contenteditable]') ? this : null;
    } };
    for (const character of ':emptyset:') {
        textNode.textContent += character;
        selection.focusOffset++;
        for (const listener of listeners.keydown) {
            listener({ target: editable, currentTarget: document, which: character.charCodeAt(0), ctrlKey: false });
        }
        for (const listener of listeners.keyup) {
            listener({ target: editable, currentTarget: document });
        }
    }

    assert.equal(textNode.textContent, '∅');
}

test('replaces a symbol in a note editor field', () => checkReplacement({ reviewer: false }));
test('replaces a symbol in a reviewer field created later', () => checkReplacement({ reviewer: true }));
