import { translations } from './translations';

function classic(de: boolean, count = 0) {
    if (count < 4) return de
        ? 'Dein Handy zeigt dir deine geheime Rolle. Nachts handelt ihr still. Tagsüber diskutiert ihr und wählt die Wölfe ab. Zu viert überleben alle die erste Nacht.'
        : 'Your phone shows your secret role. Act quietly at night. By day, talk and vote out the wolves. With four players, everyone survives the first night.';
    if (count === 4) return de
        ? 'In der ersten Nacht stirbt niemand. Der Wolf bestimmt, wer zuerst spricht. Die Seherin prüft eine Person.'
        : 'Nobody dies on the first night. The wolf picks who speaks first. The Seer checks one player.';
    if (count === 5) return de
        ? 'Der Wolf jagt nachts. Die Seherin prüft eine Person. Tagsüber stimmt ihr ab.'
        : 'The wolf hunts at night. The Seer checks one player. Vote by day.';
    if (count < 8) return de
        ? 'Der Wolf jagt nachts. Die Seherin prüft eine Person. Die Hexe kann retten oder vergiften.'
        : 'The wolf hunts at night. The Seer checks one player. The Witch can save or poison.';
    return de
        ? 'Wölfe jagen nachts. Seherin und Hexe helfen dem Dorf. Scheidet der Jäger aus, kann er jemanden mitnehmen.'
        : 'Wolves hunt at night. The Seer and Witch help the village. The Hunter can take someone with them when eliminated.';
}

export function modes(language: 'en' | 'de', count?: number) {
    const t = translations[language].modes;
    const de = language === 'de';
    return {
        CLASSIC: [t.classic.name, classic(de, count)],
        BLITZ_WOLF: [t.blitzWolf.name, de ? 'Ein Wolf, keine Sonderrollen. Nur 15 Sekunden Nacht und 30 Sekunden Tag.' : 'One wolf, no special roles. Just 15 seconds at night and 30 by day.'],
        ONE_SHOT_SEER: [t.oneShotSeer.name, de ? 'Keine Nachtopfer. Die Seherin prüft einmal. Findet den Wolf in drei Tagen, bevor nur zwei übrig sind.' : 'No night kills. The Seer gets one check. Catch the wolf in three days, before only two remain.'],
        THE_ACCUSED: [t.theAccused.name, de ? 'Ihr beginnt am Tag. Das Los bestimmt, wer sich zuerst verteidigt. Hört zu, bevor ihr abstimmt.' : 'Start by day. One player is accused at random. Hear their defence before voting.'],
        SURVIVAL_SPRINT: [t.survivalSprint.name, de ? 'Auch deine Rolle bleibt geheim. Nachts zählt nur die Stimme des Wolfs. Findet ihn vor dem Finale zu zweit.' : 'Even your own role is secret. Only the wolf’s night vote counts. Catch them before the final two.'],
    };
}
