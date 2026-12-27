import { afterEach, describe, expect, it } from 'vitest';
import { chooseLanguage, setTextLanguage, text, UserError } from '../electron/texts';

afterEach(() => setTextLanguage('en'));

describe('texts of the main process', () => {
    it('follow the language of the app', () => {
        expect(text('menu.quit')).toBe('Quit');
        setTextLanguage('fr');
        expect(text('menu.quit')).toBe('Quitter');
        setTextLanguage('en');
        expect(text('menu.quit')).toBe('Quit');
    });

    it('are in the language of the system until the operator chooses one', () => {
        expect(chooseLanguage(undefined, 'fr')).toBe('fr');
        expect(chooseLanguage(undefined, 'fr-CH')).toBe('fr');
        expect(chooseLanguage(undefined, 'en-GB')).toBe('en');
        expect(chooseLanguage(undefined, 'de-CH')).toBe('en');
        expect(chooseLanguage(undefined, '')).toBe('en');
        expect(chooseLanguage('en', 'fr-FR')).toBe('en');
        expect(chooseLanguage('fr', 'en-US')).toBe('fr');
        expect(chooseLanguage('klingon', 'fr-FR')).toBe('fr'); // from a damaged backup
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
