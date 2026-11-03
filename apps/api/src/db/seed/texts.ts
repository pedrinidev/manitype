/**
 * Textos originales escritos para ManiType (source = 'original').
 * Clasificados por idioma, tipo, dificultad y temática.
 */
import type { LanguageCode } from '@manitype/core';

export interface SeedText {
  type: 'phrase' | 'paragraph';
  difficulty: 'easy' | 'medium' | 'hard';
  topic: string;
  title?: string;
  content: string;
}

export const TEXTS: Record<LanguageCode, SeedText[]> = {
  es: [
    { type: 'phrase', difficulty: 'easy', topic: 'cotidiano', content: 'El café de la mañana sabe mejor cuando lo compartes con alguien.' },
    { type: 'phrase', difficulty: 'easy', topic: 'naturaleza', content: 'Las hojas del otoño cubren el camino de colores cálidos.' },
    { type: 'phrase', difficulty: 'easy', topic: 'mecanografía', content: 'Cada dedo tiene su tecla y cada tecla tiene su momento.' },
    { type: 'phrase', difficulty: 'easy', topic: 'cotidiano', content: 'Hoy salimos temprano para ver el mar antes de que llegue la gente.' },
    { type: 'phrase', difficulty: 'easy', topic: 'cultura', content: 'La música suena distinta cuando la escuchas en directo.' },
    { type: 'phrase', difficulty: 'easy', topic: 'deporte', content: 'El equipo entrenó bajo la lluvia sin perder la sonrisa.' },
    { type: 'phrase', difficulty: 'medium', topic: 'tecnología', content: 'Un buen programa no es el que más hace, sino el que mejor resuelve un problema.' },
    { type: 'phrase', difficulty: 'medium', topic: 'ciencia', content: 'La luz del Sol tarda unos ocho minutos en llegar hasta la Tierra.' },
    { type: 'phrase', difficulty: 'medium', topic: 'viajes', content: '¿Has pensado alguna vez en viajar sin mapa, dejándote llevar por las calles?' },
    { type: 'phrase', difficulty: 'medium', topic: 'historia', content: 'Las bibliotecas antiguas guardaban el saber de pueblos enteros en rollos frágiles.' },
    { type: 'phrase', difficulty: 'medium', topic: 'mecanografía', content: 'Escribir rápido es útil; escribir bien, sin errores, es imprescindible.' },
    { type: 'phrase', difficulty: 'medium', topic: 'naturaleza', content: 'En lo alto de la montaña, el silencio se vuelve casi tangible.' },
    { type: 'phrase', difficulty: 'hard', topic: 'ciencia', content: 'El pingüino emperador soporta inviernos de -40 grados gracias a su plumaje y a la vida en grupo.' },
    { type: 'phrase', difficulty: 'hard', topic: 'tecnología', content: 'La contraseña "larga y única" protege más que una corta llena de símbolos raros.' },
    { type: 'phrase', difficulty: 'hard', topic: 'cultura', content: '¡Qué curioso! El 23 de abril se celebra el Día del Libro en muchos países.' },
    { type: 'phrase', difficulty: 'hard', topic: 'cotidiano', content: 'Compré 3 kg de naranjas, 2 barras de pan y 1 litro de aceite por 14,75 euros.' },
    {
      type: 'paragraph', difficulty: 'easy', topic: 'naturaleza', title: 'El huerto',
      content:
        'En el huerto de mi abuela siempre había algo que hacer. En primavera sembrábamos tomates y judías, en verano regábamos al caer la tarde y en otoño recogíamos calabazas enormes. Aprendí que la tierra tiene su propio ritmo y que la paciencia también se cultiva.',
    },
    {
      type: 'paragraph', difficulty: 'easy', topic: 'cotidiano', title: 'La estación',
      content:
        'La estación de tren se despierta antes que la ciudad. Los primeros viajeros llegan con prisa, otros con sueño, y algunos con una maleta llena de planes. Cuando el tren arranca, cada ventana cuenta una historia diferente que nadie más conocerá.',
    },
    {
      type: 'paragraph', difficulty: 'easy', topic: 'mecanografía', title: 'Diez dedos',
      content:
        'Aprender a escribir con diez dedos es como aprender a montar en bicicleta. Al principio cuesta mantener el equilibrio y parece más lento que antes. Pero un día, sin darte cuenta, ya no piensas en las teclas: solo piensas en lo que quieres decir.',
    },
    {
      type: 'paragraph', difficulty: 'medium', topic: 'ciencia', title: 'Las abejas',
      content:
        'Las abejas se comunican mediante una danza. Cuando una exploradora encuentra flores, regresa a la colmena y describe con sus movimientos la dirección y la distancia del alimento. Sus compañeras interpretan el mensaje y salen volando hacia el lugar exacto. Es un lenguaje preciso que funciona desde hace millones de años.',
    },
    {
      type: 'paragraph', difficulty: 'medium', topic: 'tecnología', title: 'La primera línea',
      content:
        'Todo proyecto de software empieza con una primera línea de código, a menudo torpe y provisional. Con el tiempo, esa línea se reescribe, se prueba y se mejora. Lo importante no es acertar a la primera, sino construir un sistema que permita equivocarse, aprender y corregir sin miedo.',
    },
    {
      type: 'paragraph', difficulty: 'medium', topic: 'viajes', title: 'El cuaderno de viaje',
      content:
        'Llevo siempre un cuaderno cuando viajo. No anoto horarios ni precios, sino pequeñas cosas: el olor de una panadería, una conversación con un desconocido, el color del cielo al atardecer. Años después, al releerlo, esos detalles me devuelven al lugar mejor que cualquier fotografía.',
    },
    {
      type: 'paragraph', difficulty: 'medium', topic: 'deporte', title: 'La carrera',
      content:
        'En el kilómetro treinta de un maratón, las piernas pesan y la mente busca excusas. Los corredores con experiencia lo saben y se concentran en lo inmediato: la siguiente respiración, el siguiente paso, el siguiente avituallamiento. Dividir un reto enorme en pequeñas metas es la mejor estrategia para llegar al final.',
    },
    {
      type: 'paragraph', difficulty: 'hard', topic: 'historia', title: 'La imprenta',
      content:
        'Hacia 1450, la imprenta de tipos móviles transformó la manera de difundir el conocimiento. Antes, copiar un libro a mano podía llevar meses; después, se imprimían cientos de ejemplares en semanas. Las ideas viajaron más rápido que nunca y, con ellas, también los debates, las preguntas y las dudas.',
    },
    {
      type: 'paragraph', difficulty: 'hard', topic: 'ciencia', title: 'El agua',
      content:
        '¿Por qué el hielo flota? Al congelarse, las moléculas de agua (H2O) se ordenan en una red que ocupa un 9 % más de volumen que el líquido. Por eso los lagos se congelan de arriba abajo: la capa de hielo aísla el agua inferior, que se mantiene a unos 4 grados y permite que la vida continúe durante el invierno.',
    },
    {
      type: 'paragraph', difficulty: 'hard', topic: 'tecnología', title: 'Copias de seguridad',
      content:
        'La regla "3-2-1" resume una buena estrategia de copias de seguridad: guarda 3 copias de tus datos, en 2 soportes distintos, y 1 de ellas fuera de casa. Parece exagerado hasta el día en que un disco falla, un portátil se moja o un archivo importante desaparece sin explicación.',
    },
  ],
  en: [
    { type: 'phrase', difficulty: 'easy', topic: 'daily life', content: 'Morning coffee tastes better when you share it with someone.' },
    { type: 'phrase', difficulty: 'easy', topic: 'nature', content: 'Autumn leaves cover the path in warm and gentle colours.' },
    { type: 'phrase', difficulty: 'easy', topic: 'typing', content: 'Every finger has its key and every key has its moment.' },
    { type: 'phrase', difficulty: 'easy', topic: 'daily life', content: 'We left early today to see the sea before the crowds arrived.' },
    { type: 'phrase', difficulty: 'easy', topic: 'culture', content: 'Music sounds different when you hear it live.' },
    { type: 'phrase', difficulty: 'easy', topic: 'sport', content: 'The team trained in the rain without losing their smiles.' },
    { type: 'phrase', difficulty: 'medium', topic: 'technology', content: 'A good program is not the one that does the most, but the one that solves a problem best.' },
    { type: 'phrase', difficulty: 'medium', topic: 'science', content: 'Sunlight takes about eight minutes to travel from the Sun to the Earth.' },
    { type: 'phrase', difficulty: 'medium', topic: 'travel', content: 'Have you ever thought about travelling without a map, letting the streets guide you?' },
    { type: 'phrase', difficulty: 'medium', topic: 'history', content: 'Ancient libraries kept the knowledge of entire peoples on fragile scrolls.' },
    { type: 'phrase', difficulty: 'medium', topic: 'typing', content: 'Typing fast is useful; typing well, without errors, is essential.' },
    { type: 'phrase', difficulty: 'medium', topic: 'nature', content: 'High on the mountain, silence becomes almost something you can touch.' },
    { type: 'phrase', difficulty: 'hard', topic: 'science', content: 'Emperor penguins survive winters of -40 degrees thanks to their feathers and huddling together.' },
    { type: 'phrase', difficulty: 'hard', topic: 'technology', content: 'A "long and unique" password protects you more than a short one full of odd symbols.' },
    { type: 'phrase', difficulty: 'hard', topic: 'culture', content: "How curious! April 23 is World Book Day in many countries, isn't it?" },
    { type: 'phrase', difficulty: 'hard', topic: 'daily life', content: 'I bought 3 lb of oranges, 2 loaves of bread and 1 quart of oil for $14.75.' },
    {
      type: 'paragraph', difficulty: 'easy', topic: 'nature', title: 'The garden',
      content:
        "There was always something to do in my grandmother's garden. In spring we planted tomatoes and beans, in summer we watered at sunset and in autumn we picked enormous pumpkins. I learned that the soil has its own rhythm and that patience can be grown too.",
    },
    {
      type: 'paragraph', difficulty: 'easy', topic: 'daily life', title: 'The station',
      content:
        'The train station wakes up before the city does. The first travellers arrive in a hurry, others half asleep, and some with a suitcase full of plans. When the train pulls away, every window tells a different story that nobody else will ever know.',
    },
    {
      type: 'paragraph', difficulty: 'easy', topic: 'typing', title: 'Ten fingers',
      content:
        "Learning to type with ten fingers is like learning to ride a bike. At first it is hard to keep your balance and it feels slower than before. But one day, without noticing, you stop thinking about the keys: you only think about what you want to say.",
    },
    {
      type: 'paragraph', difficulty: 'medium', topic: 'science', title: 'Bees',
      content:
        'Bees communicate through a dance. When a scout finds flowers, it returns to the hive and describes the direction and distance of the food with its movements. Its companions interpret the message and fly straight to the right place. It is a precise language that has worked for millions of years.',
    },
    {
      type: 'paragraph', difficulty: 'medium', topic: 'technology', title: 'The first line',
      content:
        'Every software project begins with a first line of code, often clumsy and temporary. Over time that line is rewritten, tested and improved. What matters is not getting it right the first time, but building a system that lets you make mistakes, learn and fix them without fear.',
    },
    {
      type: 'paragraph', difficulty: 'medium', topic: 'travel', title: 'The travel notebook',
      content:
        "I always carry a notebook when I travel. I don't write down timetables or prices, just small things: the smell of a bakery, a chat with a stranger, the colour of the sky at dusk. Years later, reading it again brings me back to the place better than any photograph.",
    },
    {
      type: 'paragraph', difficulty: 'medium', topic: 'sport', title: 'The race',
      content:
        'At mile twenty of a marathon your legs feel heavy and your mind looks for excuses. Experienced runners know this and focus on what is next: the next breath, the next step, the next water station. Breaking a huge challenge into small goals is the best way to reach the finish line.',
    },
    {
      type: 'paragraph', difficulty: 'hard', topic: 'history', title: 'The printing press',
      content:
        "Around 1450, movable-type printing changed the way knowledge spread. Before, copying a book by hand could take months; afterwards, hundreds of copies were printed in weeks. Ideas travelled faster than ever and, with them, so did debates, questions and doubts.",
    },
    {
      type: 'paragraph', difficulty: 'hard', topic: 'science', title: 'Water',
      content:
        'Why does ice float? When water (H2O) freezes, its molecules arrange themselves in a lattice that takes up about 9% more volume than the liquid. That is why lakes freeze from the top down: the ice layer insulates the water below, which stays near 39 degrees and lets life carry on through winter.',
    },
    {
      type: 'paragraph', difficulty: 'hard', topic: 'technology', title: 'Backups',
      content:
        'The "3-2-1" rule sums up a good backup strategy: keep 3 copies of your data, on 2 different media, with 1 of them off-site. It sounds excessive until the day a drive fails, a laptop gets wet or an important file vanishes without explanation.',
    },
  ],
};
