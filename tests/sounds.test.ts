import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSettings } from '../src/i18n/parseSettings';

describe('the stored sound', () => {
    const parse = (sound: unknown) => parseSettings({ sound: JSON.stringify(sound) }).sound;
    const LOUD = { volume: 100, isMuted: false };

    it('is loud until the operator changes it', () => {
        expect(parseSettings({}).sound).toEqual(LOUD);
        expect(parse({ volume: 35, isMuted: true })).toEqual({ volume: 35, isMuted: true });
    });

    it('is loud when it is damaged, never silent by accident', () => {
        for (const raw of ['', '{oops', 'null', '7', '"5"']) expect(parseSettings({ sound: raw }).sound).toEqual(LOUD);
        for (const volume of ['50', null, 0, -20, 250, [50]]) {
            expect(parse({ volume, isMuted: true })).toEqual({ volume: 100, isMuted: true });
        }
        expect(parse({ volume: 50, isMuted: 'false' })).toEqual({ volume: 50, isMuted: false });
    });
});

describe('playing sounds', () => {
    class FakeAudio {
        static all: FakeAudio[] = [];
        volume = 1;
        muted = false;
        currentTime = 0;
        play = vi.fn(() => Promise.resolve());
        constructor() {
            FakeAudio.all.push(this);
        }
    }

    beforeEach(() => {
        FakeAudio.all = [];
        vi.stubGlobal('Audio', FakeAudio);
        vi.resetModules();
    });

    it('takes the volume from the settings, also while a sound is playing', async () => {
        const { playSound, setSound } = await import('../src/utils/sounds');
        setSound({ volume: 40, isMuted: false });
        await playSound('eliminate');
        const [sound] = FakeAudio.all;
        expect(sound).toMatchObject({ volume: 0.4, muted: false });
        setSound({ volume: 40, isMuted: true });
        expect(sound.muted).toBe(true);
        await playSound('level-start');
        expect(FakeAudio.all[1].muted).toBe(true);
        setSound({ volume: 60, isMuted: false });
        for (const each of FakeAudio.all) expect(each).toMatchObject({ volume: 0.6, muted: false });
    });

    it('starts a sound again that is still playing', async () => {
        const { playSound } = await import('../src/utils/sounds');
        await playSound('eliminate');
        FakeAudio.all[0].currentTime = 2;
        await playSound('eliminate');
        expect(FakeAudio.all).toHaveLength(1);
        expect(FakeAudio.all[0].currentTime).toBe(0);
        expect(FakeAudio.all[0].play).toHaveBeenCalledTimes(2);
    });
});
