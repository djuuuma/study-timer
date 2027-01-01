'use strict';
/* ---------- Translations ---------- */
const I18N = {
  en: {
    wallet: 'Wallet', calendar: 'Calendar', stats: 'Analysis', settings: 'Settings', newEntry: 'New entry', back: 'Back',
    balance: 'Balance', cameIn: 'In', wentOut: 'Out',
    piggy: 'Piggy bank', withWallet: (x) => `With the wallet ${x}`, putIn: 'Put in', takeOut: 'Take out',
    toPiggy: 'Into the piggy bank', fromPiggy: 'From the piggy bank', fromPiggyTile: 'From piggy', piggyHint: 'Put money aside here. It leaves the wallet and waits until you take it out.',
    piggyShort: (x) => `The piggy bank only has ${x}.`,
    setGoal: 'Set a savings goal', editGoal: 'Savings goal', goalName: 'What are you saving for?', goalAmount: 'How much do you need', goalDate: 'By when (optional)',
    goalOf: (a, b) => `${a} of ${b}`, goalLeft: (x) => `${x} to go`, goalDone: 'Goal reached!', goalReached: (n) => `Goal reached: ${n}!`,
    perMonth: (x, d) => `About ${x} a month by ${d}`, perWeek: (x, d) => `About ${x} a week by ${d}`, goalDays: (n) => `${n} left`, goalToday: 'Due today',
    goalLate: (d) => `The date has passed (${d})`, errGoalDate: 'Pick a date after today.', goalDeleted: 'Goal deleted',
    addPot: 'Add a piggy bank', editPot: 'Edit piggy bank', potAmount: (c) => `How much do you need (${c}, optional)`, allTogether: 'All together',
    potBack: (x) => `What is in it (${x}) goes back to the wallet.`, potKeep: (n) => `Its ${n} stay in the app.`,
    allEntries: 'All entries', search: 'Search', noEntries: 'Nothing here yet', noMatch: 'Nothing found', showMore: 'Show more',
    startHint: 'Tap + to add your first expense or income.',
    today: 'Today', yesterday: 'Yesterday',
    // entry form
    expense: 'Expense', income: 'Income', newCat: 'New', note: 'Note', date: 'Date', noHours: 'no hours', less: 'Less', more: 'More',
    erase: 'Erase', comma: 'Decimal point', close: 'Close',
    errAmount: 'Enter an amount.', errCatOut: 'Pick what it went on.', errCatIn: 'Pick where it came from.', errDate: 'Enter a valid date.', errFuture: 'The date cannot be in the future.',
    beforeStart: 'This date is before your starting balance, so the balance will not change.',
    saved: 'Saved', deleted: 'Deleted', added: (x) => `Added: ${x}`, undo: 'Undo',
    // opening balance
    openTitle: 'How much money do you have now?', openMsg: 'Lova counts on from here. Your earlier shifts stay in the analysis but do not change the balance.',
    openCta: 'Enter how much you have now', openWallet: 'In the wallet', openPiggy: 'In the piggy bank', fixBalance: 'Correct the balance', fixMsg: 'Enter the real amounts. Lova counts on from them.',
    // backup
    backupCta: 'It has been a while since your last backup', backupNow: 'Save a backup', later: 'Later',
    backup: 'Backup', exportJson: 'Export JSON', exportCsv: 'Export CSV', importJson: 'Import JSON',
    backupHint: 'Your data is stored only on this device. Export a JSON backup now and then; Import restores it.',
    restoreQ: 'Restore backup?', restoreMsg: (n) => `This replaces everything in the app with the backup (${n}).`,
    mergeQ: 'Add shifts from an old backup?', mergeMsg: (n) => `This backup is from the timer app. It adds ${n} that you do not have yet. Nothing is deleted.`,
    nothingNew: 'Every shift in this backup is already here.',
    restored: 'Backup restored', importFailed: 'Import failed', notBackup: 'This file is not a Lova backup.', couldNotSave: 'Could not save',
    // calendar and analysis
    prev: 'Previous', next: 'Next', month: 'Month', year: 'Year', view: 'View', noShifts: 'No shifts', expenseDay: 'Expense',
    otherIncome: 'Other income', addFor: (d) => `Add for ${d}`, left: 'Left over', overspent: 'More went out than came in', noData: 'No entries in this period',
    whereOut: 'Where it went', whereIn: 'Where it came from', perHour: (x) => `${x} per hour`,
    // settings
    jobs: 'Jobs', addJob: 'Add job', editJob: 'Edit job', name: 'Name', hoursPerShift: 'Hours per shift', amountPerShift: 'Amount per shift',
    jobHint: 'Changes apply to new shifts only. Shifts you already added stay the same.', quickJob: 'Add a job for one-tap shifts',
    catsOut: 'Expense categories', catsIn: 'Income categories', addCat: 'Add category', editCat: 'Edit category', iconLabel: 'Icon', colorLabel: 'Color',
    deleteQ: (x) => `Delete "${x}"?`, keepMsg: (n) => `Its ${n} stay in the app. Only the button is removed.`,
    badName: 'Enter a name.', badHours: 'Enter hours between 0 and 24.', badAmount: 'Enter an amount of 0 or more.',
    look: 'Look', appearance: 'Appearance', themeSystem: 'System', themeLight: 'Light', themeDark: 'Dark', language: 'Language', currency: 'Currency',
    weekStart: 'Week starts on', monday: 'Monday', sunday: 'Sunday', version: (v) => `Version ${v}`,
    delete: 'Delete', cancel: 'Cancel', save: 'Save', ok: 'OK', replace: 'Replace', add: 'Add',
  },
  bs: {
    wallet: 'Novčanik', calendar: 'Kalendar', stats: 'Analiza', settings: 'Postavke', newEntry: 'Novi unos', back: 'Nazad',
    balance: 'Stanje', cameIn: 'Ušlo', wentOut: 'Otišlo',
    piggy: 'Kasica', withWallet: (x) => `S novčanikom ${x}`, putIn: 'Stavi', takeOut: 'Uzmi',
    toPiggy: 'U kasicu', fromPiggy: 'Iz kasice', fromPiggyTile: 'Iz kasice', piggyHint: 'Ovdje ostavljaš novac sa strane. Izlazi iz novčanika i čeka dok ga ne uzmeš.',
    piggyShort: (x) => `U kasici ima samo ${x}.`,
    setGoal: 'Postavi cilj štednje', editGoal: 'Cilj štednje', goalName: 'Za šta štediš?', goalAmount: 'Koliko ti treba', goalDate: 'Do kada (nije obavezno)',
    goalOf: (a, b) => `${a} od ${b}`, goalLeft: (x) => `Još ${x}`, goalDone: 'Cilj dostignut!', goalReached: (n) => `Cilj dostignut: ${n}!`,
    perMonth: (x, d) => `Oko ${x} mjesečno do ${d}`, perWeek: (x, d) => `Oko ${x} sedmično do ${d}`, goalDays: (n) => `Do roka: ${n}`, goalToday: 'Rok je danas',
    goalLate: (d) => `Rok je prošao (${d})`, errGoalDate: 'Izaberi datum poslije današnjeg.', goalDeleted: 'Cilj obrisan',
    addPot: 'Dodaj kasicu', editPot: 'Uredi kasicu', potAmount: (c) => `Koliko ti treba (${c}, nije obavezno)`, allTogether: 'Sve zajedno',
    potBack: (x) => `Ono što je u njoj (${x}) vraća se u novčanik.`, potKeep: (n) => `Upisano ostaje u aplikaciji (${n}).`,
    allEntries: 'Svi unosi', search: 'Pretraži', noEntries: 'Još nema unosa', noMatch: 'Ništa nije pronađeno', showMore: 'Prikaži još',
    startHint: 'Dodirni + za prvi trošak ili prihod.',
    today: 'Danas', yesterday: 'Jučer',
    expense: 'Trošak', income: 'Prihod', newCat: 'Nova', note: 'Bilješka', date: 'Datum', noHours: 'bez sati', less: 'Manje', more: 'Više',
    erase: 'Obriši cifru', comma: 'Zarez', close: 'Zatvori',
    errAmount: 'Upiši iznos.', errCatOut: 'Izaberi na šta je otišlo.', errCatIn: 'Izaberi odakle je došlo.', errDate: 'Unesi ispravan datum.', errFuture: 'Datum ne može biti u budućnosti.',
    beforeStart: 'Ovaj datum je prije početnog stanja, pa se stanje neće promijeniti.',
    saved: 'Sačuvano', deleted: 'Obrisano', added: (x) => `Dodano: ${x}`, undo: 'Poništi',
    openTitle: 'Koliko novca imaš sada?', openMsg: 'Lova računa odavde. Ranije smjene ostaju u analizi, ali ne mijenjaju stanje.',
    openCta: 'Upiši koliko novca imaš sada', openWallet: 'U novčaniku', openPiggy: 'U kasici', fixBalance: 'Ispravi stanje', fixMsg: 'Upiši koliko stvarno imaš. Lova računa dalje odatle.',
    backupCta: 'Odavno nisi napravio rezervnu kopiju', backupNow: 'Sačuvaj kopiju', later: 'Kasnije',
    backup: 'Rezervna kopija', exportJson: 'Izvezi JSON', exportCsv: 'Izvezi CSV', importJson: 'Uvezi JSON',
    backupHint: 'Podaci se čuvaju samo na ovom uređaju. Povremeno izvezi JSON kopiju, a Uvoz je vraća.',
    restoreQ: 'Vratiti rezervnu kopiju?', restoreMsg: (n) => `Ovo zamjenjuje sve u aplikaciji kopijom (${n}).`,
    mergeQ: 'Dodati smjene iz stare kopije?', mergeMsg: (n) => `Ova kopija je iz aplikacije s tajmerima. Dodaje ono što još nemaš (${n}). Ništa se ne briše.`,
    nothingNew: 'Sve smjene iz ove kopije već imaš.',
    restored: 'Kopija vraćena', importFailed: 'Uvoz nije uspio', notBackup: 'Ovo nije rezervna kopija aplikacije Lova.', couldNotSave: 'Nije moguće sačuvati',
    prev: 'Prethodno', next: 'Sljedeće', month: 'Mjesec', year: 'Godina', view: 'Prikaz', noShifts: 'Nema smjena', expenseDay: 'Trošak',
    otherIncome: 'Ostali prihod', addFor: (d) => `Dodaj za ${d}`, left: 'Preostalo', overspent: 'Otišlo je više nego što je ušlo', noData: 'Nema unosa u ovom periodu',
    whereOut: 'Gdje je otišlo', whereIn: 'Odakle je došlo', perHour: (x) => `${x} po satu`,
    jobs: 'Poslovi', addJob: 'Dodaj posao', editJob: 'Uredi posao', name: 'Naziv', hoursPerShift: 'Sati po smjeni', amountPerShift: 'Iznos po smjeni',
    jobHint: 'Promjene važe samo za nove smjene. Već upisane smjene ostaju iste.', quickJob: 'Dodaj posao za smjene jednim dodirom',
    catsOut: 'Kategorije troškova', catsIn: 'Kategorije prihoda', addCat: 'Dodaj kategoriju', editCat: 'Uredi kategoriju', iconLabel: 'Ikona', colorLabel: 'Boja',
    deleteQ: (x) => `Obrisati "${x}"?`, keepMsg: (n) => `Upisano ostaje u aplikaciji (${n}). Uklanja se samo dugme.`,
    badName: 'Unesi naziv.', badHours: 'Unesi sate između 0 i 24.', badAmount: 'Unesi iznos od 0 ili više.',
    look: 'Prikaz', appearance: 'Izgled', themeSystem: 'Sistem', themeLight: 'Svijetlo', themeDark: 'Tamno', language: 'Jezik', currency: 'Valuta',
    weekStart: 'Sedmica počinje', monday: 'Ponedjeljak', sunday: 'Nedjelja', version: (v) => `Verzija ${v}`,
    delete: 'Obriši', cancel: 'Otkaži', save: 'Sačuvaj', ok: 'U redu', replace: 'Zamijeni', add: 'Dodaj',
  },
};

// Names the first categories get. After that they are the user's own and never translated.
const FIRST_CATS = {
  en: { food: 'Food', fuel: 'Fuel', bills: 'Bills', drinks: 'Going out', clothes: 'Clothes', other: 'Other', gift: 'Gift', sale: 'Sale', refund: 'Refund', cash: 'Other' },
  bs: { food: 'Hrana', fuel: 'Gorivo', bills: 'Računi', drinks: 'Izlasci', clothes: 'Odjeća', other: 'Ostalo', gift: 'Poklon', sale: 'Prodaja', refund: 'Povrat', cash: 'Ostalo' },
};

// Plural nouns: English has 2 forms, Bosnian 3 (1 smjena, 2 smjene, 5 smjena).
const NOUNS = {
  en: { shift: ['shift', 'shifts'], entry: ['entry', 'entries'], day: ['day', 'days'] },
  bs: { shift: ['smjena', 'smjene', 'smjena'], entry: ['unos', 'unosa', 'unosa'], day: ['dan', 'dana', 'dana'] },
};
function plural(n, noun) {
  const f = NOUNS[settings.lang][noun];
  if (settings.lang === 'en') return `${n} ${n === 1 ? f[0] : f[1]}`;
  const d = n % 10, h = n % 100;
  return `${n} ${d === 1 && h !== 11 ? f[0] : d >= 2 && d <= 4 && (h < 12 || h > 14) ? f[1] : f[2]}`;
}

function t(key, ...args) {
  const v = I18N[settings.lang][key] ?? I18N.en[key] ?? key;
  return typeof v === 'function' ? v(...args) : v;
}

// Bosnian names are built in, because some browsers ship without Bosnian calendar data.
const DATE_NAMES = {
  bs: {
    weekdays: ['nedjelja', 'ponedjeljak', 'utorak', 'srijeda', 'četvrtak', 'petak', 'subota'],
    months: ['januar', 'februar', 'mart', 'april', 'maj', 'juni', 'juli', 'august', 'septembar', 'oktobar', 'novembar', 'decembar'],
    letters: ['N', 'P', 'U', 'S', 'Č', 'P', 'S'],
  },
  en: {
    weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    letters: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  },
};
