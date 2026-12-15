import { translations } from './translations';

export function modes(language: 'en' | 'de') {
    const t = translations[language].modes;
    const de = language === 'de';
    return {
        CLASSIC: [t.classic.name, de ? 'Für die erste Runde. Wölfe jagen nachts. Seherin und Hexe helfen dem Dorf. Tagsüber stimmen alle ab.' : 'For your first game. Wolves hunt at night. The Seer and Witch help the village. Everyone votes by day.'],
        BLITZ_WOLF: [t.blitzWolf.name, de ? 'Ein Wolf, keine Sonderrollen. Nur 15 Sekunden Nacht und 30 Sekunden Tag.' : 'One wolf, no special roles. Just 15 seconds at night and 30 by day.'],
        ONE_SHOT_SEER: [t.oneShotSeer.name, de ? 'Keine Nachtopfer. Die Seherin prüft eine Person. Findet den Wolf in drei Tagen.' : 'No night kills. The Seer gets one check. Find the wolf in three days.'],
        THE_ACCUSED: [t.theAccused.name, de ? 'Eine zufällige Person steht unter Verdacht. Hört euch ihre Verteidigung an, bevor ihr abstimmt.' : 'One random player stands accused. Hear their defence before voting.'],
        SURVIVAL_SPRINT: [t.survivalSprint.name, de ? 'Auch deine eigene Rolle bleibt geheim. Nachts zählt nur die Stimme des Wolfs. Findet ihn vor dem Finale zu zweit.' : 'Even your own role is secret. Only the wolf’s night vote counts. Catch them before the final two.'],
    };
}
