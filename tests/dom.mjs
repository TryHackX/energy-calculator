class FakeElement {
    constructor(id = "") {
        Object.assign(this, { id, nodeType: 1, isConnected: true, disabled: false, tabIndex: 0, value: "", textContent: "", dataset: {}, children: [], attributes: {}, listeners: {}, names: new Set() });
    }
    get classList() {
        const names = this.names;
        return {
            add: (c) => names.add(c),
            remove: (c) => names.delete(c),
            contains: (c) => names.has(c),
            toggle: (c, on = !names.has(c)) => (on ? names.add(c) : names.delete(c)),
        };
    }
    set className(value) {
        this.names = new Set(value.split(" "));
    }
    setAttribute(name, value) {
        this.attributes[name] = value;
    }
    removeAttribute(name) {
        delete this.attributes[name];
    }
    addEventListener(type, fn) {
        (this.listeners[type] ||= []).push(fn);
    }
    fire(type) {
        for (const fn of this.listeners[type] || []) fn({ type, target: this, currentTarget: this });
    }
    append(...nodes) {
        this.children.push(...nodes);
    }
    replaceChildren(...nodes) {
        this.children = nodes;
    }
    focus() {
        document.activeElement = this;
    }
    select() {}
    remove() {}
    matches() {
        return false;
    }
    closest() {
        return null;
    }
    contains() {
        return false;
    }
    querySelector(selector) {
        return selector.startsWith("#") ? document.getElementById(selector.slice(1)) : null;
    }
    querySelectorAll() {
        return [];
    }
    getClientRects() {
        return [1];
    }
}

export function fakeDocument() {
    globalThis.window ||= {};
    const byId = new Map(),
        body = new FakeElement();
    return {
        body,
        activeElement: body,
        documentElement: new FakeElement(),
        getElementById: (id) => byId.get(id) || byId.set(id, new FakeElement(id)).get(id),
        createElement: () => new FakeElement(),
        createTextNode: (text) => ({ nodeType: 3, textContent: text }),
        querySelectorAll: () => [],
        querySelector: () => null,
        addEventListener() {},
        dispatchEvent() {},
    };
}
