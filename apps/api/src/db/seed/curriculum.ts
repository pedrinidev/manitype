/**
 * Currículo de la academia (contenido original). Las lecciones de teclas se
 * construyen a partir de la distribución de teclado del núcleo: el dedo de cada
 * tecla y las palabras de práctica se derivan de los datos, no se escriben a mano.
 */
import { WORDLISTS, createRng, fingerFor, type Finger, type LanguageCode, type LayoutId, type SkillTier } from '@manitype/core';

export interface SeedExercise {
  kind: 'drill' | 'words' | 'phrase' | 'paragraph';
  content: string;
}

export interface SeedLesson {
  slug: string;
  level: SkillTier;
  category: string;
  title: string;
  objective: string;
  instructions: string;
  newKeys: string;
  targetWpm: number;
  minAccuracy: number;
  exercises: SeedExercise[];
}

export interface SeedCourse {
  slug: string;
  language: LanguageCode;
  layout: LayoutId;
  title: string;
  description: string;
  lessons: SeedLesson[];
}

const FINGER_NAMES: Record<LanguageCode, Record<Finger, string>> = {
  es: {
    lp: 'meñique izquierdo', lr: 'anular izquierdo', lm: 'corazón izquierdo', li: 'índice izquierdo',
    ri: 'índice derecho', rm: 'corazón derecho', rr: 'anular derecho', rp: 'meñique derecho', th: 'pulgar',
  },
  en: {
    lp: 'left pinky', lr: 'left ring finger', lm: 'left middle finger', li: 'left index finger',
    ri: 'right index finger', rm: 'right middle finger', rr: 'right ring finger', rp: 'right pinky', th: 'thumb',
  },
};

/** Patrón de repetición determinista con las teclas indicadas. */
function drill(keys: string[], groups: number, seed: number): string {
  const rng = createRng(seed);
  const out: string[] = [];
  for (const key of keys) out.push(key.repeat(3));
  for (let i = 0; i < groups; i++) {
    const length = rng.int(2, 4);
    let group = '';
    for (let j = 0; j < length; j++) group += rng.pick(keys);
    out.push(group);
  }
  return out.join(' ');
}

/** Palabras reales escritas solo con las teclas aprendidas (o pseudopalabras si hay pocas). */
function wordsWith(language: LanguageCode, allowed: string, count: number, seed: number, mustInclude = ''): string {
  const set = new Set([...allowed]);
  const rng = createRng(seed);
  const candidates = WORDLISTS[language].filter(
    (w) => w.length >= 2 && [...w].every((c) => set.has(c)) && (!mustInclude || [...mustInclude].some((c) => w.includes(c))),
  );
  const letters = [...set].filter((c) => c !== ' ');
  const pseudo = (): string => Array.from({ length: rng.int(2, 4) }, () => rng.pick(letters)).join('');
  const pool = candidates.length >= 6 ? candidates : [...candidates, ...Array.from({ length: 12 }, pseudo)];
  return Array.from({ length: count }, () => rng.pick(pool)).join(' ');
}

function describeKeys(language: LanguageCode, layout: LayoutId, keys: string): string {
  return [...keys]
    .map((k) => {
      const finger = fingerFor(layout, k);
      const label = k === ' ' ? (language === 'es' ? 'espacio' : 'space') : k.toUpperCase();
      return finger ? `${label} → ${FINGER_NAMES[language][finger]}` : label;
    })
    .join(language === 'es' ? '; ' : '; ');
}

interface KeyStage {
  slug: string;
  level: SkillTier;
  category: 'home_row' | 'top_row' | 'bottom_row';
  keys: string;
  title: Record<LanguageCode, string>;
}

const KEY_STAGES: Record<LanguageCode, KeyStage[]> = {
  es: [
    { slug: 'fila-central-f-j', level: 'beginner', category: 'home_row', keys: 'fj', title: { es: 'Fila central: F y J', en: '' } },
    { slug: 'fila-central-d-k', level: 'beginner', category: 'home_row', keys: 'dk', title: { es: 'Fila central: D y K', en: '' } },
    { slug: 'fila-central-s-l', level: 'beginner', category: 'home_row', keys: 'sl', title: { es: 'Fila central: S y L', en: '' } },
    { slug: 'fila-central-a-n', level: 'beginner', category: 'home_row', keys: 'añ', title: { es: 'Fila central: A y Ñ', en: '' } },
    { slug: 'fila-central-g-h', level: 'beginner', category: 'home_row', keys: 'gh', title: { es: 'Fila central: G y H', en: '' } },
    { slug: 'fila-superior-e-i', level: 'basic', category: 'top_row', keys: 'ei', title: { es: 'Fila superior: E e I', en: '' } },
    { slug: 'fila-superior-r-u', level: 'basic', category: 'top_row', keys: 'ru', title: { es: 'Fila superior: R y U', en: '' } },
    { slug: 'fila-superior-t-y', level: 'basic', category: 'top_row', keys: 'ty', title: { es: 'Fila superior: T e Y', en: '' } },
    { slug: 'fila-superior-w-o', level: 'basic', category: 'top_row', keys: 'wo', title: { es: 'Fila superior: W y O', en: '' } },
    { slug: 'fila-superior-q-p', level: 'basic', category: 'top_row', keys: 'qp', title: { es: 'Fila superior: Q y P', en: '' } },
    { slug: 'fila-inferior-v-m', level: 'basic', category: 'bottom_row', keys: 'vm', title: { es: 'Fila inferior: V y M', en: '' } },
    { slug: 'fila-inferior-c-coma', level: 'basic', category: 'bottom_row', keys: 'c,', title: { es: 'Fila inferior: C y coma', en: '' } },
    { slug: 'fila-inferior-x-punto', level: 'basic', category: 'bottom_row', keys: 'x.', title: { es: 'Fila inferior: X y punto', en: '' } },
    { slug: 'fila-inferior-z-b-n', level: 'basic', category: 'bottom_row', keys: 'zbn-', title: { es: 'Fila inferior: Z, B, N y guion', en: '' } },
  ],
  en: [
    { slug: 'home-row-f-j', level: 'beginner', category: 'home_row', keys: 'fj', title: { es: '', en: 'Home row: F and J' } },
    { slug: 'home-row-d-k', level: 'beginner', category: 'home_row', keys: 'dk', title: { es: '', en: 'Home row: D and K' } },
    { slug: 'home-row-s-l', level: 'beginner', category: 'home_row', keys: 'sl', title: { es: '', en: 'Home row: S and L' } },
    { slug: 'home-row-a-semicolon', level: 'beginner', category: 'home_row', keys: 'a;', title: { es: '', en: 'Home row: A and semicolon' } },
    { slug: 'home-row-g-h', level: 'beginner', category: 'home_row', keys: 'gh', title: { es: '', en: 'Home row: G and H' } },
    { slug: 'top-row-e-i', level: 'basic', category: 'top_row', keys: 'ei', title: { es: '', en: 'Top row: E and I' } },
    { slug: 'top-row-r-u', level: 'basic', category: 'top_row', keys: 'ru', title: { es: '', en: 'Top row: R and U' } },
    { slug: 'top-row-t-y', level: 'basic', category: 'top_row', keys: 'ty', title: { es: '', en: 'Top row: T and Y' } },
    { slug: 'top-row-w-o', level: 'basic', category: 'top_row', keys: 'wo', title: { es: '', en: 'Top row: W and O' } },
    { slug: 'top-row-q-p', level: 'basic', category: 'top_row', keys: 'qp', title: { es: '', en: 'Top row: Q and P' } },
    { slug: 'bottom-row-v-m', level: 'basic', category: 'bottom_row', keys: 'vm', title: { es: '', en: 'Bottom row: V and M' } },
    { slug: 'bottom-row-c-comma', level: 'basic', category: 'bottom_row', keys: 'c,', title: { es: '', en: 'Bottom row: C and comma' } },
    { slug: 'bottom-row-x-period', level: 'basic', category: 'bottom_row', keys: 'x.', title: { es: '', en: 'Bottom row: X and period' } },
    { slug: 'bottom-row-z-b-n', level: 'basic', category: 'bottom_row', keys: 'zbn/', title: { es: '', en: 'Bottom row: Z, B, N and slash' } },
  ],
};

const T = {
  es: {
    courseTitle: 'Curso de mecanografía · Español QWERTY',
    courseDescription:
      'Aprende a escribir sin mirar el teclado desde cero: postura, fila central, filas superior e inferior, mayúsculas, números, signos, símbolos y textos completos. Cada lección indica su objetivo y te recomienda cómo continuar.',
    keyObjective: (keys: string) => `Escribir ${keys} sin mirar el teclado manteniendo los dedos en la fila central.`,
    keyInstructions: (desc: string, row: string) =>
      `Teclas nuevas: ${desc}. ${row} Pulsa con suavidad, mantén la muñeca quieta y regresa siempre a la posición base (índices sobre F y J). Prioriza la precisión: la velocidad llegará sola.`,
    rows: {
      home_row: 'Son teclas de la fila central: el dedo solo baja, no se desplaza.',
      top_row: 'Estira el dedo hacia arriba y ligeramente hacia fuera; vuelve a la fila central después de cada pulsación.',
      bottom_row: 'Flexiona el dedo hacia abajo sin levantar la palma; vuelve a la fila central.',
    },
  },
  en: {
    courseTitle: 'Touch typing course · English QWERTY',
    courseDescription:
      'Learn to type without looking at the keyboard from scratch: posture, home row, top and bottom rows, capitals, numbers, punctuation, symbols and full texts. Every lesson states its goal and recommends how to continue.',
    keyObjective: (keys: string) => `Type ${keys} without looking at the keyboard while keeping your fingers anchored on the home row.`,
    keyInstructions: (desc: string, row: string) =>
      `New keys: ${desc}. ${row} Press gently, keep your wrists still and always return to the home position (index fingers on F and J). Focus on accuracy: speed will follow.`,
    rows: {
      home_row: 'These are home row keys: your finger only presses down, it does not travel.',
      top_row: 'Reach up and slightly outward, then return to the home row after every keystroke.',
      bottom_row: 'Curl your finger down without lifting your palm, then return to the home row.',
    },
  },
} as const;

function keyLesson(language: LanguageCode, layout: LayoutId, stage: KeyStage, learned: string, index: number): SeedLesson {
  const t = T[language];
  const keysLabel = [...stage.keys].map((k) => k.toUpperCase()).join(', ');
  const levelTargets: Record<SkillTier, [number, number]> = { beginner: [8, 90], basic: [15, 92], intermediate: [25, 93], advanced: [40, 94], expert: [60, 96] };
  const [targetWpm, minAccuracy] = levelTargets[stage.level];
  const letters = [...stage.keys].filter((k) => /\p{L}/u.test(k));
  return {
    slug: stage.slug,
    level: stage.level,
    category: stage.category,
    title: stage.title[language],
    objective: t.keyObjective(keysLabel),
    instructions: t.keyInstructions(describeKeys(language, layout, stage.keys), t.rows[stage.category]),
    newKeys: stage.keys,
    targetWpm,
    minAccuracy,
    exercises: [
      { kind: 'drill', content: drill([...stage.keys], 10, 100 + index) },
      { kind: 'drill', content: drill([...new Set([...stage.keys, ...learned.slice(-6)])].filter((k) => k !== ' '), 14, 200 + index) },
      { kind: 'words', content: wordsWith(language, learned + stage.keys, 14, 300 + index, letters.join('')) },
    ],
  };
}

interface StaticLesson extends Omit<SeedLesson, 'exercises'> {
  exercises: SeedExercise[];
}

function staticLessons(language: LanguageCode): { intro: StaticLesson[]; later: StaticLesson[] } {
  const homeRow = language === 'es' ? 'asdf ñlkj' : 'asdf ;lkj';
  if (language === 'es') {
    return {
      intro: [
        {
          slug: 'bienvenida', level: 'beginner', category: 'intro', title: 'Bienvenida a la mecanografía',
          objective: 'Entender qué es escribir al tacto y cómo practicar con ManiType.',
          instructions:
            'Escribir al tacto significa usar los diez dedos sin mirar el teclado. Cada dedo es responsable de un grupo de teclas. Practica sesiones cortas (10–15 minutos al día), da prioridad a la precisión y deja que la velocidad aumente con el tiempo. El teclado en pantalla te muestra qué dedo usar en cada tecla.',
          newKeys: 'fj', targetWpm: 5, minAccuracy: 85,
          exercises: [{ kind: 'drill', content: 'fff jjj fff jjj fj fj jf jf fjf jfj' }],
        },
        {
          slug: 'postura-y-manos', level: 'beginner', category: 'theory', title: 'Posición correcta de las manos',
          objective: 'Adoptar una postura cómoda y colocar las manos en la posición base.',
          instructions:
            'Siéntate con la espalda apoyada, los pies en el suelo y los codos a la altura del teclado. Coloca los índices sobre F y J (tienen una pequeña marca en relieve), y el resto de dedos sobre A, S, D y K, L, Ñ. Los pulgares descansan sobre la barra espaciadora. Las muñecas no deben apoyarse con fuerza ni doblarse.',
          newKeys: 'asdfjklñ', targetWpm: 5, minAccuracy: 85,
          exercises: [{ kind: 'drill', content: `${homeRow} ${homeRow} asdf ñlkj fdsa jklñ` }],
        },
        {
          slug: 'distribucion-dedos', level: 'beginner', category: 'theory', title: 'Distribución de los dedos',
          objective: 'Conocer qué dedo pulsa cada tecla.',
          instructions:
            'Cada dedo cubre una columna inclinada del teclado: meñique izquierdo (Q, A, Z), anular izquierdo (W, S, X), corazón izquierdo (E, D, C), índice izquierdo (R, T, F, G, V, B), índice derecho (Y, U, H, J, N, M), corazón derecho (I, K, coma), anular derecho (O, L, punto) y meñique derecho (P, Ñ, guion y las teclas de los extremos). Observa los colores del teclado en pantalla: cada color es un dedo.',
          newKeys: 'asdfjklñ', targetWpm: 6, minAccuracy: 88,
          exercises: [{ kind: 'drill', content: 'aaa sss ddd fff jjj kkk lll ñññ asdf jklñ' }],
        },
      ],
      later: [
        {
          slug: 'mayusculas', level: 'intermediate', category: 'capitals', title: 'Letras mayúsculas',
          objective: 'Escribir mayúsculas usando la tecla Mayús de la mano contraria.',
          instructions:
            'Para una mayúscula, mantén pulsada la tecla Mayús con el meñique de la mano contraria a la letra y pulsa la letra. Ejemplo: para la F (mano izquierda) usa la Mayús derecha. Suelta Mayús en cuanto termines.',
          newKeys: '', targetWpm: 20, minAccuracy: 92,
          exercises: [
            { kind: 'words', content: 'Ana Luis Marta Pedro Sofía Juan Elena Diego Laura Carlos Madrid Lima Quito Sevilla' },
            { kind: 'phrase', content: 'La Luna sale de noche. Hoy Marta y Juan visitan Valencia. El Sol calienta la Tierra.' },
          ],
        },
        {
          slug: 'numeros-1-5', level: 'intermediate', category: 'numbers', title: 'Números del 1 al 5',
          objective: 'Alcanzar la fila de números con la mano izquierda sin perder la posición.',
          instructions:
            'Los números 1 y 2 se pulsan con meñique y anular, el 3 con el corazón y el 4 y el 5 con el índice izquierdo. Estira el dedo dos filas hacia arriba y vuelve a la fila central.',
          newKeys: '12345', targetWpm: 18, minAccuracy: 90,
          exercises: [
            { kind: 'drill', content: '111 222 333 444 555 12 23 34 45 54 43 32 21 135 241 352 413 524' },
            { kind: 'words', content: '12 dedos 34 teclas 5 filas 21 días 45 minutos 13 lecciones 2 manos 51 palabras' },
          ],
        },
        {
          slug: 'numeros-6-0', level: 'intermediate', category: 'numbers', title: 'Números del 6 al 0',
          objective: 'Escribir los números de la mano derecha y combinarlos con los anteriores.',
          instructions:
            'El 6 y el 7 se pulsan con el índice derecho, el 8 con el corazón, el 9 con el anular y el 0 con el meñique. Practica números completos como años y cantidades.',
          newKeys: '67890', targetWpm: 18, minAccuracy: 90,
          exercises: [
            { kind: 'drill', content: '666 777 888 999 000 67 78 89 90 09 98 87 76 680 796 907 860' },
            { kind: 'words', content: '1975 2026 360 grados 48 horas 100 metros 7 días 12 meses 365 días 2048 bytes' },
          ],
        },
        {
          slug: 'signos-puntuacion', level: 'intermediate', category: 'punctuation', title: 'Signos de puntuación',
          objective: 'Escribir con soltura signos de apertura y cierre, punto y coma y dos puntos.',
          instructions:
            'En español, las preguntas y exclamaciones llevan signo de apertura (¿ ¡) y de cierre (? !). ¡ está a la derecha del 0 y ¿ con Mayús en la misma tecla; ? es Mayús + apóstrofo. El punto y coma es Mayús + coma, y los dos puntos Mayús + punto.',
          newKeys: '¿?¡!;:', targetWpm: 22, minAccuracy: 92,
          exercises: [
            { kind: 'phrase', content: '¿Qué hora es? ¡Qué alegría verte! Hoy aprendí tres cosas: postura, ritmo y precisión.' },
            { kind: 'phrase', content: '¿Vienes mañana? Sí; llegaré pronto. ¡Perfecto! Trae lo necesario: agua, fruta y paciencia.' },
          ],
        },
        {
          slug: 'tildes-dieresis', level: 'intermediate', category: 'punctuation', title: 'Tildes y diéresis',
          objective: 'Escribir vocales acentuadas y ü con la tecla muerta.',
          instructions:
            'La tilde (´) es una tecla muerta: púlsala y después la vocal (´ + a = á). Para la diéresis usa Mayús + ´ y luego la u (ü). La tecla está a la derecha de la Ñ y se pulsa con el meñique derecho.',
          newKeys: 'áéíóúü', targetWpm: 20, minAccuracy: 92,
          exercises: [
            { kind: 'words', content: 'más está también después canción lección rápido último árbol fácil pingüino cigüeña' },
            { kind: 'phrase', content: 'El pingüino caminó rápido por el hielo. Mañana practicaré la lección más difícil.' },
          ],
        },
        {
          slug: 'simbolos-especiales', level: 'advanced', category: 'symbols', title: 'Símbolos especiales',
          objective: 'Escribir símbolos frecuentes en correos, programación y documentos.',
          instructions:
            'Muchos símbolos están en la fila de números con Mayús ($ % & / ( ) =) o con AltGr (@ # €). Los símbolos + * están junto a la P, y < > junto a la Z. Identifica la tecla en el teclado en pantalla antes de pulsar.',
          newKeys: '@#$%&/()=+*', targetWpm: 20, minAccuracy: 90,
          exercises: [
            { kind: 'drill', content: '@ @ # # $ $ % % & & / / ( ) = = + + * * < >' },
            { kind: 'words', content: 'hola@correo.es #tema 50% 20$ a&b (nota) 3+4=7 2*5 a/b <etiqueta>' },
          ],
        },
        {
          slug: 'ejercicios-combinados', level: 'advanced', category: 'combined', title: 'Ejercicios combinados',
          objective: 'Combinar letras, mayúsculas, números y signos sin perder el ritmo.',
          instructions: 'Mantén un ritmo constante aunque aparezcan teclas menos frecuentes. Si fallas, respira, corrige y continúa.',
          newKeys: '', targetWpm: 30, minAccuracy: 93,
          exercises: [
            { kind: 'phrase', content: 'El 3 de mayo de 2026 llegaron 45 personas al taller; ¿cuántas volverán el lunes?' },
            { kind: 'phrase', content: 'Pedido nº 1287: 2 teclados, 3 ratones y 1 monitor (total: 412,50 €). ¡Gracias!' },
          ],
        },
        {
          slug: 'palabras-frecuentes', level: 'advanced', category: 'words', title: 'Palabras frecuentes',
          objective: 'Automatizar las palabras más comunes del español.',
          instructions: 'Las palabras frecuentes se escriben como un solo gesto. Intenta leer la palabra completa antes de escribirla.',
          newKeys: '', targetWpm: 35, minAccuracy: 94,
          exercises: [
            { kind: 'words', content: 'que de la el en y los se del las un por con no una su para es al lo como más pero sus le ya' },
            { kind: 'words', content: 'tiempo casa mundo vida día parte trabajo ciudad forma lugar persona familia agua noche mano historia' },
          ],
        },
        {
          slug: 'frases', level: 'advanced', category: 'phrases', title: 'Frases',
          objective: 'Escribir frases completas con mayúsculas y puntuación.',
          instructions: 'Lee un poco por delante de lo que escribes. Así el siguiente movimiento estará preparado.',
          newKeys: '', targetWpm: 38, minAccuracy: 94,
          exercises: [
            { kind: 'phrase', content: 'La práctica diaria vale más que una sesión larga una vez por semana.' },
            { kind: 'phrase', content: 'Escribir sin mirar el teclado libera la vista para pensar en lo que quieres decir.' },
          ],
        },
        {
          slug: 'parrafos', level: 'expert', category: 'paragraphs', title: 'Párrafos',
          objective: 'Mantener velocidad y precisión durante textos largos.',
          instructions: 'En textos largos la constancia importa más que los picos de velocidad. Relaja los hombros y mantén el ritmo.',
          newKeys: '', targetWpm: 45, minAccuracy: 95,
          exercises: [
            {
              kind: 'paragraph',
              content:
                'Cada mañana, el mercado del barrio se llena de colores y voces. Los vendedores colocan las frutas con cuidado, saludan a los vecinos por su nombre y recomiendan lo que está en su punto. Allí nadie tiene prisa: comprar también es una forma de conversar.',
            },
          ],
        },
        {
          slug: 'velocidad-avanzada', level: 'expert', category: 'advanced', title: 'Velocidad avanzada',
          objective: 'Superar las 60 palabras por minuto con buena precisión.',
          instructions: 'Busca un ritmo fluido y regular. Evita corregir de forma impulsiva: si el error está lejos, termina la palabra y sigue.',
          newKeys: '', targetWpm: 60, minAccuracy: 95,
          exercises: [
            {
              kind: 'paragraph',
              content:
                'La velocidad no consiste en mover los dedos más deprisa, sino en eliminar pausas. Cuando cada tecla tiene su dedo y cada dedo vuelve a su sitio, el pensamiento fluye directamente hacia la pantalla y escribir se convierte en algo tan natural como hablar.',
            },
          ],
        },
        {
          slug: 'precision-experta', level: 'expert', category: 'advanced', title: 'Precisión experta',
          objective: 'Escribir textos exigentes con al menos un 98 % de precisión.',
          instructions: 'Ralentiza ligeramente en los signos y las mayúsculas. La meta de esta lección es no cometer errores.',
          newKeys: '', targetWpm: 50, minAccuracy: 98,
          exercises: [
            {
              kind: 'paragraph',
              content:
                '¿Sabías que el 14 de marzo se celebra el día del número pi (3,14)? Ese día, en muchas escuelas, el alumnado recita decimales, resuelve acertijos y comparte tartas redondas: una excusa perfecta para disfrutar de las matemáticas.',
            },
          ],
        },
      ],
    };
  }
  return {
    intro: [
      {
        slug: 'welcome', level: 'beginner', category: 'intro', title: 'Welcome to touch typing',
        objective: 'Understand what touch typing is and how to practice with ManiType.',
        instructions:
          'Touch typing means using all ten fingers without looking at the keyboard. Each finger is responsible for a group of keys. Practice in short sessions (10–15 minutes a day), prioritise accuracy and let speed grow over time. The on-screen keyboard shows which finger to use for every key.',
        newKeys: 'fj', targetWpm: 5, minAccuracy: 85,
        exercises: [{ kind: 'drill', content: 'fff jjj fff jjj fj fj jf jf fjf jfj' }],
      },
      {
        slug: 'hand-position', level: 'beginner', category: 'theory', title: 'Correct hand position',
        objective: 'Adopt a comfortable posture and place your hands in the home position.',
        instructions:
          'Sit with your back supported, feet flat on the floor and elbows level with the keyboard. Place your index fingers on F and J (they have a small raised bump) and the remaining fingers on A, S, D and K, L, semicolon. Your thumbs rest on the space bar. Do not bend or press your wrists on the desk.',
        newKeys: 'asdfjkl;', targetWpm: 5, minAccuracy: 85,
        exercises: [{ kind: 'drill', content: `${homeRow} ${homeRow} asdf ;lkj fdsa jkl;` }],
      },
      {
        slug: 'finger-map', level: 'beginner', category: 'theory', title: 'Finger placement',
        objective: 'Learn which finger presses each key.',
        instructions:
          'Each finger covers a slanted column: left pinky (Q, A, Z), left ring (W, S, X), left middle (E, D, C), left index (R, T, F, G, V, B), right index (Y, U, H, J, N, M), right middle (I, K, comma), right ring (O, L, period) and right pinky (P, semicolon, slash and the outer keys). Each colour on the on-screen keyboard is one finger.',
        newKeys: 'asdfjkl;', targetWpm: 6, minAccuracy: 88,
        exercises: [{ kind: 'drill', content: 'aaa sss ddd fff jjj kkk lll ;;; asdf jkl;' }],
      },
    ],
    later: [
      {
        slug: 'capital-letters', level: 'intermediate', category: 'capitals', title: 'Capital letters',
        objective: 'Type capitals using the Shift key of the opposite hand.',
        instructions:
          'To type a capital letter, hold Shift with the pinky of the hand opposite to the letter and press the letter. Example: for F (left hand) use the right Shift. Release Shift as soon as you are done.',
        newKeys: '', targetWpm: 20, minAccuracy: 92,
        exercises: [
          { kind: 'words', content: 'Anna Luke Maria Peter Sophie John Ellen David Laura Carl London Lima Boston Dublin' },
          { kind: 'phrase', content: 'The Moon rises at night. Today Maria and John visit Seattle. The Sun warms the Earth.' },
        ],
      },
      {
        slug: 'numbers-1-5', level: 'intermediate', category: 'numbers', title: 'Numbers 1 to 5',
        objective: 'Reach the number row with the left hand without losing your position.',
        instructions:
          'Numbers 1 and 2 are pressed with the pinky and ring finger, 3 with the middle finger, and 4 and 5 with the left index finger. Reach two rows up and return to the home row.',
        newKeys: '12345', targetWpm: 18, minAccuracy: 90,
        exercises: [
          { kind: 'drill', content: '111 222 333 444 555 12 23 34 45 54 43 32 21 135 241 352 413 524' },
          { kind: 'words', content: '12 fingers 34 keys 5 rows 21 days 45 minutes 13 lessons 2 hands 51 words' },
        ],
      },
      {
        slug: 'numbers-6-0', level: 'intermediate', category: 'numbers', title: 'Numbers 6 to 0',
        objective: 'Type the right-hand numbers and combine them with the previous ones.',
        instructions: '6 and 7 use the right index finger, 8 the middle finger, 9 the ring finger and 0 the pinky. Practice full numbers such as years and amounts.',
        newKeys: '67890', targetWpm: 18, minAccuracy: 90,
        exercises: [
          { kind: 'drill', content: '666 777 888 999 000 67 78 89 90 09 98 87 76 680 796 907 860' },
          { kind: 'words', content: '1975 2026 360 degrees 48 hours 100 meters 7 days 12 months 365 days 2048 bytes' },
        ],
      },
      {
        slug: 'punctuation-marks', level: 'intermediate', category: 'punctuation', title: 'Punctuation marks',
        objective: 'Type question marks, exclamation marks, semicolons and colons fluently.',
        instructions:
          'The question mark is Shift + slash and the exclamation mark is Shift + 1. The colon is Shift + semicolon. Keep your hands anchored and use the opposite Shift key.',
        newKeys: '?!;:', targetWpm: 22, minAccuracy: 92,
        exercises: [
          { kind: 'phrase', content: 'What time is it? How lovely to see you! Today I learned three things: posture, rhythm and accuracy.' },
          { kind: 'phrase', content: 'Are you coming tomorrow? Yes; I will arrive early. Perfect! Bring what you need: water, fruit and patience.' },
        ],
      },
      {
        slug: 'quotes-apostrophes', level: 'intermediate', category: 'punctuation', title: 'Quotes and apostrophes',
        objective: 'Type apostrophes and quotation marks with the right pinky.',
        instructions: 'The apostrophe is to the right of the semicolon; Shift + apostrophe produces double quotes. Contractions such as "don\'t" and "it\'s" are very common in English.',
        newKeys: '\'"', targetWpm: 22, minAccuracy: 92,
        exercises: [
          { kind: 'words', content: "don't it's I'm you're we'll they've can't won't isn't that's" },
          { kind: 'phrase', content: 'She said "practice daily" and it\'s true: you won\'t regret it.' },
        ],
      },
      {
        slug: 'special-symbols', level: 'advanced', category: 'symbols', title: 'Special symbols',
        objective: 'Type symbols common in email, programming and documents.',
        instructions: 'Most symbols live on the number row with Shift (! @ # $ % ^ & * ( )). Brackets and braces sit next to P. Locate the key on the on-screen keyboard before pressing it.',
        newKeys: '@#$%&*()-=+', targetWpm: 20, minAccuracy: 90,
        exercises: [
          { kind: 'drill', content: '@ @ # # $ $ % % & & * * ( ) - - = = + + [ ] { }' },
          { kind: 'words', content: 'hello@mail.com #topic 50% $20 a&b (note) 3+4=7 2*5 a/b [item] {key}' },
        ],
      },
      {
        slug: 'combined-drills', level: 'advanced', category: 'combined', title: 'Combined drills',
        objective: 'Combine letters, capitals, numbers and punctuation without losing rhythm.',
        instructions: 'Keep a steady pace even when less frequent keys appear. If you slip, breathe, fix it and move on.',
        newKeys: '', targetWpm: 30, minAccuracy: 93,
        exercises: [
          { kind: 'phrase', content: 'On May 3, 2026, 45 people joined the workshop; how many will return on Monday?' },
          { kind: 'phrase', content: 'Order #1287: 2 keyboards, 3 mice and 1 monitor (total: $412.50). Thank you!' },
        ],
      },
      {
        slug: 'common-words', level: 'advanced', category: 'words', title: 'Common words',
        objective: 'Automate the most common English words.',
        instructions: 'Frequent words are typed as a single gesture. Try to read the whole word before typing it.',
        newKeys: '', targetWpm: 35, minAccuracy: 94,
        exercises: [
          { kind: 'words', content: 'the be to of and a in that have it for not on with he as you do at this but his by from they' },
          { kind: 'words', content: 'time world life hand part child eye woman place week case point number group problem fact house water' },
        ],
      },
      {
        slug: 'sentences', level: 'advanced', category: 'phrases', title: 'Sentences',
        objective: 'Type complete sentences with capitals and punctuation.',
        instructions: 'Read slightly ahead of what you type, so the next movement is already prepared.',
        newKeys: '', targetWpm: 38, minAccuracy: 94,
        exercises: [
          { kind: 'phrase', content: 'Daily practice is worth more than one long session once a week.' },
          { kind: 'phrase', content: 'Typing without looking at the keyboard frees your eyes to think about what you want to say.' },
        ],
      },
      {
        slug: 'paragraphs', level: 'expert', category: 'paragraphs', title: 'Paragraphs',
        objective: 'Keep speed and accuracy throughout long texts.',
        instructions: 'In long texts consistency matters more than bursts of speed. Relax your shoulders and keep the rhythm.',
        newKeys: '', targetWpm: 45, minAccuracy: 95,
        exercises: [
          {
            kind: 'paragraph',
            content:
              'Every morning the neighbourhood market fills with colours and voices. Vendors arrange the fruit carefully, greet their neighbours by name and recommend whatever is perfectly ripe. Nobody is in a hurry there: shopping is also a way of having a conversation.',
          },
        ],
      },
      {
        slug: 'advanced-speed', level: 'expert', category: 'advanced', title: 'Advanced speed',
        objective: 'Go beyond 60 words per minute with good accuracy.',
        instructions: 'Look for a fluid, even rhythm. Avoid impulsive corrections: if the error is far behind, finish the word and keep going.',
        newKeys: '', targetWpm: 60, minAccuracy: 95,
        exercises: [
          {
            kind: 'paragraph',
            content:
              'Speed is not about moving your fingers faster but about removing pauses. When every key has its finger and every finger returns home, your thoughts flow straight onto the screen and typing becomes as natural as speaking.',
          },
        ],
      },
      {
        slug: 'expert-accuracy', level: 'expert', category: 'advanced', title: 'Expert accuracy',
        objective: 'Type demanding texts with at least 98% accuracy.',
        instructions: 'Slow down slightly on symbols and capitals. The goal of this lesson is to make no mistakes.',
        newKeys: '', targetWpm: 50, minAccuracy: 98,
        exercises: [
          {
            kind: 'paragraph',
            content:
              'Did you know that Pi Day is celebrated on March 14 (3.14)? On that day, many schools recite digits, solve puzzles and share round pies: a perfect excuse to enjoy mathematics.',
          },
        ],
      },
    ],
  };
}

export function buildCourse(language: LanguageCode): SeedCourse {
  const layout: LayoutId = language === 'es' ? 'es-qwerty' : 'en-qwerty';
  const { intro, later } = staticLessons(language);
  const lessons: SeedLesson[] = [...intro];
  let learned = ' ';
  KEY_STAGES[language].forEach((stage, index) => {
    lessons.push(keyLesson(language, layout, stage, learned, index));
    learned += stage.keys;
    if (stage.slug.includes('g-h')) {
      lessons.push({
        slug: language === 'es' ? 'fila-central-completa' : 'home-row-complete',
        level: 'beginner',
        category: 'home_row',
        title: language === 'es' ? 'Fila central completa' : 'Complete home row',
        objective: language === 'es' ? 'Escribir palabras usando solo la fila central.' : 'Type words using only the home row.',
        instructions:
          language === 'es'
            ? 'Ya dominas toda la fila central. Escribe palabras reales sin mirar el teclado y usa el pulgar para el espacio.'
            : 'You now know the whole home row. Type real words without looking and use your thumb for the space bar.',
        newKeys: '',
        targetWpm: 10,
        minAccuracy: 90,
        exercises: [
          { kind: 'words', content: wordsWith(language, learned, 16, 900) },
          { kind: 'words', content: wordsWith(language, learned, 20, 901) },
        ],
      });
    }
  });
  lessons.push(...later);
  const t = T[language];
  return { slug: language === 'es' ? 'mecanografia-es' : 'touch-typing-en', language, layout, title: t.courseTitle, description: t.courseDescription, lessons };
}
