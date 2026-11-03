/**
 * Listas de palabras frecuentes elaboradas para ManiType (vocabulario común,
 * sin reproducir listas de terceros). Se ordenan aproximadamente de más a menos
 * frecuente; los primeros índices forman el nivel "fácil".
 */
import type { LanguageCode } from '../types.js';

const ES = `
de la que el en y a los se del las un por con no una su para es al lo como más pero sus le ya o este sí porque esta
entre cuando muy sin sobre también me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso
ante ellos esto antes algunos unos yo otro otras otra él tanto esa estos mucho nada muchos cual poco ella estar estas
algo nosotros mi mis tú te tu tus ellas bien casa tiempo año día vida mundo hombre mujer niño niña parte trabajo país
ciudad forma caso momento lugar persona familia agua noche mano historia punto problema ejemplo grupo verdad palabra
nombre cuenta idea padre madre hijo hija hermano amigo amiga escuela libro mesa puerta ventana calle camino coche tren
avión ciencia arte música juego equipo empresa mercado precio dinero valor fuerza poder guerra paz luz sol luna mar río
montaña árbol flor tierra cielo aire fuego nieve lluvia viento color rojo azul verde blanco negro grande pequeño nuevo
viejo bueno malo mejor peor alto bajo largo corto fácil difícil rápido lento fuerte claro oscuro feliz triste libre
posible importante general social público nacional personal real simple común propio último primero segundo cierto
mismo cada siempre nunca ahora después luego hoy ayer mañana aquí allí cerca lejos así además todavía entonces mientras
según hacia ser tener hacer decir ir ver dar saber querer llegar pasar deber poner parecer quedar creer hablar llevar
dejar seguir encontrar llamar venir pensar salir volver tomar conocer vivir sentir tratar mirar contar empezar esperar
buscar entrar escribir perder ocurrir entender pedir recibir recordar terminar permitir aparecer conseguir comenzar
servir sacar necesitar mantener resultar leer caer cambiar presentar crear abrir considerar acabar ganar formar traer
partir aceptar realizar comprender lograr explicar preguntar tocar reconocer estudiar alcanzar nacer dirigir correr
utilizar pagar ayudar gustar jugar escuchar cumplir ofrecer descubrir levantar intentar usar cabeza corazón ojo cara
voz pie brazo cuerpo piel señor señora compañía español enseñar sueño otoño diseño dueño baño cariño araña uña leña
acción canción nación razón atención información educación situación relación población comunicación dirección decisión
opinión televisión lección práctica teclado técnica número página rápida lápiz útil café mamá papá jamás quizás aún
país río frío tío maíz oído pingüino vergüenza cigüeña semana mes hora minuto segundo mañana tarde invierno verano
primavera comida pan leche fruta manzana naranja plátano queso huevo carne pescado arroz sopa cocina plato vaso
cuchara tenedor cuchillo silla cama ropa zapato camisa pantalón abrigo bolso reloj llave papel carta mensaje teléfono
pantalla ordenador ratón archivo carpeta programa código dato red sistema proceso proyecto objetivo resultado
pregunta respuesta tema clase curso nivel prueba error acierto velocidad precisión ritmo dedo tecla fila letra frase
párrafo texto línea espacio marca signo símbolo cifra suma resta viaje mapa playa bosque campo pueblo puente torre
museo parque jardín plaza mercado tienda banco hospital iglesia oficina fábrica granja barco bicicleta autobús metro
estación aeropuerto hotel restaurante teatro cine concierto partido carrera medalla premio triunfo derrota empate
`;

const EN = `
the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an
will my one all would there their what so up out if about who get which go me when make can like time no just him know
take people into year your good some could them see other than then now look only come its over think also back after
use two how our work first well way even new want because any these give day most us is was are been has had were said
did each many much more very own same such long little great old big high small large next early young important few
public able last right left late hard real best better sure free full true whole clear easy strong quick simple open
world life hand part child eye woman man place week case point number group problem fact house water money story
school family book word business question night home friend power city game music idea keyboard light river mountain
forest garden window letter paper picture color table chair door room street road car train plane boat bike bridge
tower park beach island ocean river lake field farm town country state market price value company team member leader
teacher student doctor artist writer player driver worker father mother sister brother daughter son baby animal dog
cat bird fish horse tree flower grass rain snow wind fire earth sky sun moon star cloud stone sand ice summer winter
spring autumn morning evening today tomorrow yesterday always never often sometimes again still already almost enough
together around between under above below behind before during without within across through against along toward
find tell ask seem feel try leave call keep let begin help talk turn start show hear play run move live believe hold
bring happen write provide sit stand lose pay meet include continue set learn change lead understand watch follow stop
create speak read allow add spend grow offer remember love consider appear buy wait serve die send expect build stay
fall cut reach kill remain suggest raise pass sell require report decide pull explain hope develop carry break receive
agree support hit produce eat cover catch draw choose cause point listen travel practice improve type finish measure
speed accuracy rhythm finger key row letter phrase sentence paragraph text line space mark sign symbol digit answer
result lesson level test error goal record score badge streak rank challenge race winner friendly quiet bright happy
gentle careful honest brave calm curious patient proud warm cold fresh clean busy empty heavy light dark soft loud sweet
`;

function toList(raw: string): readonly string[] {
  return Object.freeze([...new Set(raw.split(/\s+/).filter(Boolean))]);
}

export const WORDLISTS: Record<LanguageCode, readonly string[]> = {
  es: toList(ES),
  en: toList(EN),
};

/** Combinaciones de letras que suelen resultar difíciles en cada idioma. */
export const DIFFICULT_COMBOS: Record<LanguageCode, readonly string[]> = {
  es: ['ción', 'mbr', 'str', 'rr', 'll', 'qu', 'gue', 'gui', 'pr', 'tr', 'bl', 'cl', 'gr', 'fr', 'cr', 'br', 'nst', 'ns', 'xp', 'ñ', 'ue', 'ie', 'au', 'ei', 'pl'],
  en: ['th', 'ing', 'tion', 'str', 'ough', 'ck', 'wh', 'qu', 'ph', 'sch', 'ght', 'nk', 'ea', 'ou', 'ai', 'ly', 'er', 'ed', 'sh', 'ch', 'tw', 'sw', 'mb', 'kn', 'wr'],
};
