// What the main process says to the operator: menus, dialogs and errors. The texts of the
// pages are in src/i18n/.

import type { Language } from '../shared/types';

const en = {
    'menu.file': 'File',
    'menu.showControlPanel': 'Show Control Panel',
    'menu.quit': 'Quit',
    'menu.edit': 'Edit',
    'menu.undo': 'Undo',
    'menu.redo': 'Redo',
    'menu.cut': 'Cut',
    'menu.copy': 'Copy',
    'menu.paste': 'Paste',
    'menu.selectAll': 'Select All',
    'menu.window': 'Window',
    'menu.fullScreen': 'Toggle Full Screen',
    'menu.minimize': 'Minimize',
    'menu.close': 'Close',

    'startup.failed': 'Deal me in could not start',
    'startup.newerData': 'This data was saved by a newer version of Deal me in. Please update the app.',
    'startup.noCopy':
        'Before updating your data, the app keeps a copy of it, and that copy could not be made. Please check that there is free disk space and that this folder can be written to:\n{folder}',

    'backup.fileType': 'Deal me in backup',
    'backup.notABackup': 'This file is not a Deal me in backup.',
    'backup.newer': 'This backup was created by a newer version of the app. Update the app, then import again.',
    'backup.tooLarge': 'The archive is larger than 1 GB. Use smaller player photos.',
    'backup.damaged': 'This backup is damaged: {detail}.',
    'backup.notSaved': 'The backup could not be saved: {detail}',
    'backup.imported': 'The data was imported, but some images are missing',
    'backup.missingImages': '{n} image(s) could not be restored: {files}.\n\nYour previous data was saved to {path}.',

    'file.unreadable': 'The selected file could not be read.',
    'file.tooLarge': 'The selected file is larger than 50 MB.',

    'structure.unreadable': 'The levels of this structure cannot be read. Choose another one, or create it again.',
    'structure.missing': 'This structure does not exist anymore.',
    'tournament.unreadable': 'The saved state of this tournament cannot be read.',
    'tournament.notSaved':
        'The current tournament could not be saved, so it must stay open. Check that there is free disk space.',
} as const;

export type TextKey = keyof typeof en;

const fr: Record<TextKey, string> = {
    'menu.file': 'Fichier',
    'menu.showControlPanel': 'Afficher le tableau de bord',
    'menu.quit': 'Quitter',
    'menu.edit': 'Édition',
    'menu.undo': 'Annuler',
    'menu.redo': 'Rétablir',
    'menu.cut': 'Couper',
    'menu.copy': 'Copier',
    'menu.paste': 'Coller',
    'menu.selectAll': 'Tout sélectionner',
    'menu.window': 'Fenêtre',
    'menu.fullScreen': 'Plein écran',
    'menu.minimize': 'Réduire',
    'menu.close': 'Fermer',

    'startup.failed': "Deal me in n'a pas pu démarrer",
    'startup.newerData':
        "Ces données ont été enregistrées par une version plus récente de Deal me in. Veuillez mettre à jour l'application.",
    'startup.noCopy':
        "Avant de mettre à jour vos données, l'application en garde une copie, et cette copie n'a pas pu être faite. Vérifiez qu'il reste de la place sur le disque et qu'il est possible d'écrire dans ce dossier :\n{folder}",

    'backup.fileType': 'Sauvegarde Deal me in',
    'backup.notABackup': "Ce fichier n'est pas une sauvegarde Deal me in.",
    'backup.newer':
        "Cette sauvegarde a été créée par une version plus récente de l'application. Mettez l'application à jour, puis importez à nouveau.",
    'backup.tooLarge': "L'archive dépasse 1 Go. Utilisez des photos plus petites.",
    'backup.damaged': 'Cette sauvegarde est endommagée : {detail}.',
    'backup.notSaved': "La sauvegarde n'a pas pu être enregistrée : {detail}",
    'backup.imported': 'Les données ont été importées, mais des images manquent',
    'backup.missingImages':
        "{n} image(s) n'ont pas pu être restaurées : {files}.\n\nVos données précédentes ont été enregistrées dans {path}.",

    'file.unreadable': "Le fichier choisi n'a pas pu être lu.",
    'file.tooLarge': 'Le fichier choisi dépasse 50 Mo.',

    'structure.unreadable':
        'Les niveaux de cette structure ne peuvent pas être lus. Choisissez-en une autre, ou recréez-la.',
    'structure.missing': "Cette structure n'existe plus.",
    'tournament.unreadable': "L'état enregistré de ce tournoi ne peut pas être lu.",
    'tournament.notSaved':
        "Le tournoi en cours n'a pas pu être enregistré et doit donc rester ouvert. Vérifiez qu'il reste de la place sur le disque.",
};

let texts: Record<TextKey, string> = en;

// The language the operator chose in the settings, or else that of the system, given as a
// locale such as "fr-CH". Systems in any other language get English.
export function chooseLanguage(chosen: string | undefined, systemLocale: string): Language {
    if (chosen === 'en' || chosen === 'fr') return chosen;
    return systemLocale.startsWith('fr') ? 'fr' : 'en';
}

export function setTextLanguage(language: Language) {
    texts = language === 'fr' ? fr : en;
}

export const text = (key: TextKey, values: Record<string, string | number> = {}): string =>
    texts[key].replace(/\{(\w+)\}/g, (placeholder, name: string) => String(values[name] ?? placeholder));

// An error whose message is meant for the operator. The page shows it as it is
// (src/hooks/useAction.ts); of any other error it only says that something went wrong.
export class UserError extends Error {
    override name = 'UserError';

    constructor(key: TextKey, values?: Record<string, string | number>, options?: ErrorOptions) {
        super(text(key, values), options);
    }
}
