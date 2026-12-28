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

    'recovery.damaged': 'The database is damaged',
    'recovery.explanation':
        'It contains your players, tournaments and results. You can go back to a backup. Nothing will be deleted: the damaged file is kept, whatever you choose.',
    'recovery.copies':
        'Copies the app has made. A newer backup of your own is better: choose it with “Another backup…”.',
    'recovery.copy': '{date} (players: {players}, tournaments: {tournaments})',
    'recovery.noCopies': 'The app has no copy of its own. If you have exported your data, choose that file.',
    'recovery.canBeRescued':
        'The app can still read players: {players}, tournaments: {tournaments}. Choose “Keep what can be read” to go on with that.',
    'recovery.nothingMissing': 'As far as the app can tell, nothing you need is missing.',
    'recovery.lost': 'Cannot be read, at most: {list}.',
    'recovery.lostPlayers': 'players: {n}',
    'recovery.lostTournaments': 'tournaments: {n}',
    'recovery.lostResults': 'places in tournaments: {n}',
    'recovery.lostStructures': 'structures: {n}',
    'recovery.lostSettings': 'the settings',
    'recovery.stopped': 'These tournaments were running and cannot be continued: {names}.',
    'recovery.guessed':
        'The currency, the entry fee or the structure of these tournaments cannot be read: {names}. The app takes {currency}, and the entry fee from the results.',
    'recovery.details': 'Location: {file}\nDetails: {detail}',
    'recovery.useCopy': 'Go back to {date}',
    'recovery.chooseOther': 'Another backup…',
    'recovery.choose': 'Choose a backup…',
    'recovery.startEmpty': 'Start without data',
    'recovery.rescue': 'Keep what can be read',
    'recovery.quit': 'Quit',
    'recovery.failed': 'That did not work. Nothing has been changed.',
    'recovery.copyDamaged': 'This backup is damaged too: {detail}.',
    'recovery.notMoved':
        'The damaged database could not be moved out of the way. Another program may be using it. Close that program, or restart the computer, and try again.\n\n{detail}',
    'recovery.rescued': 'The app goes on with what could be read',
    'recovery.restored': 'Your data is back, as it was on {date}',
    'recovery.empty': 'The app starts without data',
    'recovery.importLater': 'If you find a backup, import it with Settings → Import backup…',
    'recovery.kept': 'The damaged database was kept:\n{path}',
    'recovery.missingImages': '{n} image(s) could not be restored: {files}.',

    'backup.fileType': 'Deal me in backup',
    'backup.notABackup': 'This file is not a Deal me in backup.',
    'backup.newer': 'This backup was created by a newer version of the app. Update the app, then import again.',
    'backup.tooLarge': 'The archive is larger than 1 GB. Use smaller player photos.',
    'backup.damaged': 'This backup is damaged: {detail}.',
    'backup.databaseDamaged':
        'The database is damaged. Close the app and start it again: it then helps you to keep what can be read, or to go back to a backup.',
    'backup.notSaved': 'The backup could not be saved: {detail}',
    'backup.imported': 'The data was imported, but some images are missing',
    'backup.missingImages': '{n} image(s) could not be restored: {files}.\n\nYour previous data was saved to {path}.',

    'file.unreadable': 'The selected file could not be read.',
    'file.tooLarge': 'The selected file is larger than 50 MB.',

    'structure.unreadable': 'The levels of this structure cannot be read. Choose another one, or create it again.',
    'structure.missing': 'This structure does not exist anymore.',
    'tournament.changedBeforeSaving':
        'The tournament has changed in the meantime, for example with a phone. Nothing was saved. Check the places again.',
    'tournament.seatTaken': 'Someone else has just been given this seat. Choose another one.',
    'tournament.purchaseUndone': 'Someone has just undone a purchase of this player. Nothing was recorded.',
    'phone.cannotStart': 'Phones cannot connect: the app is not allowed to use the network.',
    'phone.otherTournament': 'The computer has opened another tournament. Nothing was changed.',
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

    'recovery.damaged': 'La base de données est endommagée',
    'recovery.explanation':
        'Elle contient vos joueurs, vos tournois et vos résultats. Vous pouvez revenir à une sauvegarde. Rien ne sera supprimé : le fichier endommagé est conservé, quel que soit votre choix.',
    'recovery.copies':
        "Copies faites par l'application. Si vous avez une sauvegarde plus récente, elle est préférable : choisissez-la avec « Autre sauvegarde… ».",
    'recovery.copy': '{date} (joueurs : {players}, tournois : {tournaments})',
    'recovery.noCopies': "L'application n'a pas de copie. Si vous avez exporté vos données, choisissez ce fichier.",
    'recovery.canBeRescued':
        "L'application peut encore lire : joueurs : {players}, tournois : {tournaments}. Choisissez « Garder ce qui est lisible » pour continuer avec cela.",
    'recovery.nothingMissing': "Pour autant que l'application puisse en juger, rien d'utile ne manque.",
    'recovery.lost': 'Illisible, au maximum : {list}.',
    'recovery.lostPlayers': 'joueurs : {n}',
    'recovery.lostTournaments': 'tournois : {n}',
    'recovery.lostResults': 'places dans des tournois : {n}',
    'recovery.lostStructures': 'structures : {n}',
    'recovery.lostSettings': 'les paramètres',
    'recovery.stopped': 'Ces tournois étaient en cours et ne peuvent pas être repris : {names}.',
    'recovery.guessed':
        "La devise, le droit d'entrée ou la structure de ces tournois sont illisibles : {names}. L'application prend {currency}, et le droit d'entrée des résultats.",
    'recovery.details': 'Emplacement : {file}\nDétails : {detail}',
    'recovery.useCopy': 'Revenir au {date}',
    'recovery.chooseOther': 'Autre sauvegarde…',
    'recovery.choose': 'Choisir une sauvegarde…',
    'recovery.startEmpty': 'Commencer sans données',
    'recovery.rescue': 'Garder ce qui est lisible',
    'recovery.quit': 'Quitter',
    'recovery.failed': "Cela n'a pas fonctionné. Rien n'a été modifié.",
    'recovery.copyDamaged': 'Cette sauvegarde est endommagée elle aussi : {detail}.',
    'recovery.notMoved':
        "La base de données endommagée n'a pas pu être déplacée. Un autre programme l'utilise peut-être. Fermez-le, ou redémarrez l'ordinateur, puis réessayez.\n\n{detail}",
    'recovery.rescued': "L'application continue avec ce qui était lisible",
    'recovery.restored': "Vos données sont de retour, telles qu'elles étaient le {date}",
    'recovery.empty': "L'application démarre sans données",
    'recovery.importLater': 'Si vous retrouvez une sauvegarde, importez-la avec Paramètres → Importer une sauvegarde…',
    'recovery.kept': 'La base de données endommagée a été conservée :\n{path}',
    'recovery.missingImages': "{n} image(s) n'ont pas pu être restaurées : {files}.",

    'backup.fileType': 'Sauvegarde Deal me in',
    'backup.notABackup': "Ce fichier n'est pas une sauvegarde Deal me in.",
    'backup.newer':
        "Cette sauvegarde a été créée par une version plus récente de l'application. Mettez l'application à jour, puis importez à nouveau.",
    'backup.tooLarge': "L'archive dépasse 1 Go. Utilisez des photos plus petites.",
    'backup.damaged': 'Cette sauvegarde est endommagée : {detail}.',
    'backup.databaseDamaged':
        "La base de données est endommagée. Fermez l'application et relancez-la : elle vous aidera à garder ce qui est lisible ou à revenir à une sauvegarde.",
    'backup.notSaved': "La sauvegarde n'a pas pu être enregistrée : {detail}",
    'backup.imported': 'Les données ont été importées, mais des images manquent',
    'backup.missingImages':
        "{n} image(s) n'ont pas pu être restaurées : {files}.\n\nVos données précédentes ont été enregistrées dans {path}.",

    'file.unreadable': "Le fichier choisi n'a pas pu être lu.",
    'file.tooLarge': 'Le fichier choisi dépasse 50 Mo.',

    'structure.unreadable':
        'Les niveaux de cette structure ne peuvent pas être lus. Choisissez-en une autre, ou recréez-la.',
    'structure.missing': "Cette structure n'existe plus.",
    'tournament.changedBeforeSaving':
        "Le tournoi a changé entre-temps, par exemple depuis un téléphone. Rien n'a été enregistré. Vérifiez à nouveau les places.",
    'tournament.seatTaken': "Quelqu'un d'autre vient de recevoir ce siège. Choisissez-en un autre.",
    'tournament.purchaseUndone': "Quelqu'un vient d'annuler un achat de ce joueur. Rien n'a été enregistré.",
    'phone.cannotStart':
        "Les téléphones ne peuvent pas se connecter : l'application n'est pas autorisée à utiliser le réseau.",
    'phone.otherTournament': "L'ordinateur a ouvert un autre tournoi. Rien n'a été modifié.",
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

export const formatDate = (date: Date): string =>
    date.toLocaleString(texts === fr ? 'fr-FR' : 'en-GB', { dateStyle: 'long', timeStyle: 'short' });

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
