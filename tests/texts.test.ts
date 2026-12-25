import { afterEach, describe, expect, it } from 'vitest';
import { setTextLanguage, text, UserError } from '../electron/texts';

afterEach(() => setTextLanguage('en'));

describe('texts of the main process', () => {
    it('follow the language of the app, or of the system before that is known', () => {
        expect(text('menu.quit')).toBe('Quit');
        setTextLanguage('fr');
        expect(text('menu.quit')).toBe('Quitter');
        setTextLanguage('fr-CH');
        expect(text('menu.quit')).toBe('Quitter');
        setTextLanguage('de-CH');
        expect(text('menu.quit')).toBe('Quit');
        setTextLanguage(undefined);
        expect(text('menu.quit')).toBe('Quit');
    });

    it('fill in values without looking inside them', () => {
        expect(text('backup.missingImages', { n: 1, files: '{path}', path: 'C:\\$&' })).toBe(
            '1 image(s) could not be restored: {path}.\n\nYour previous data was saved to C:\\$&.',
        );
    });

    // Electron hands an error to the page as text, name first; useAction() looks for it.
    it('mark errors that are meant for the operator', () => {
        const passedOn = `Error: Error invoking remote method 'addPlayer': ${String(new UserError('file.tooLarge'))}`;
        expect(passedOn).toMatch(/: UserError: The selected file is larger than 50 MB\.$/);
    });
});
