export const TariffState = {
    getKey: () => "kwh_tariff",
    save(e) {
        localStorage.setItem(this.getKey(), JSON.stringify(e));
    },
    get() {
        const e = localStorage.getItem(this.getKey());
        return e ? JSON.parse(e) : null;
    },
    isConfigured() {
        return !!localStorage.getItem(this.getKey());
    },
};
// Selected billing period: null (standard 30 days), {year, month} or
// {type:"range", from, to}. Stored per active profile via slots.js snapshots.
export const PeriodState = {
    getKey: () => "kwh_period",
    set(ctx) {
        ctx
            ? localStorage.setItem(this.getKey(), JSON.stringify(ctx))
            : localStorage.removeItem(this.getKey());
    },
    get() {
        try {
            const raw = localStorage.getItem(this.getKey());
            if (!raw) return null;
            const ctx = JSON.parse(raw);
            if (ctx && "range" === ctx.type && ctx.from && ctx.to) return ctx;
            if (ctx && "number" == typeof ctx.year && "number" == typeof ctx.month) return ctx;
            return null;
        } catch {
            return null;
        }
    },
};
export const DeviceState = {
    getKey: () => "kwh_devices",
    getAll() {
        const e = localStorage.getItem(this.getKey());
        return e ? JSON.parse(e) : [];
    },
    save(e) {
        const t = this.getAll(),
            s = t.findIndex((t) => t.id === e.id);
        (s >= 0 ? (t[s] = e) : t.push(e), localStorage.setItem(this.getKey(), JSON.stringify(t)));
    },
    delete(e) {
        const t = this.getAll().filter((t) => t.id !== e);
        localStorage.setItem(this.getKey(), JSON.stringify(t));
    },
};
