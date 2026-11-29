export function createSecureAuthStorage(runtime) {
    const validate = key => {
        if (typeof key !== 'string' || !/^(?:sb-[a-z0-9-]+-auth-token|firebase:authUser:[^:]+:\[[^\]]+\])$/.test(key))
            throw new Error('Unsupported secure storage key.');
        return key;
    };

    return {
        async getItem(input) {
            return (await runtime.getItem({key: validate(input)})).value ?? null;
        },
        async setItem(input, value) {
            await runtime.setItem({key: validate(input), value});
        },
        async removeItem(input) {
            await runtime.removeItem({key: validate(input)});
        },
    };
}
