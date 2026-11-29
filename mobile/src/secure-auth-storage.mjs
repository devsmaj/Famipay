export function createSecureAuthStorage(runtime, legacyStorage) {
    const validate = key => {
        if (typeof key !== 'string' || !/^sb-[a-z0-9-]+-auth-token$/.test(key))
            throw new Error('Unsupported secure storage key.');
        return key;
    };

    return {
        async getItem(input) {
            const key = validate(input);
            const result = await runtime.getItem({key});
            if (typeof result.value === 'string') {
                legacyStorage.removeItem(key);
                return result.value;
            }
            const legacy = legacyStorage.getItem(key);
            if (legacy !== null) {
                await runtime.setItem({key, value: legacy});
                legacyStorage.removeItem(key);
                return legacy;
            }
            return null;
        },
        async setItem(input, value) {
            const key = validate(input);
            await runtime.setItem({key, value});
            legacyStorage.removeItem(key);
        },
        async removeItem(input) {
            const key = validate(input);
            await runtime.removeItem({key});
            legacyStorage.removeItem(key);
        },
    };
}
