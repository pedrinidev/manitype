# Métricas del motor de mecanografía

Implementación: `packages/core/src/engine/`. Las mismas funciones se ejecutan en el navegador (vista en vivo) y en el servidor (resultado oficial por *replay*).

## Modelo de entrada

- El texto objetivo `T` es una cadena. La entrada `I` es la cadena escrita por el usuario. La posición `i` de `I` se compara con `T[i]`.
- Cada evento del registro es `[t, k]`:
  - `t` = milisegundos desde la **primera pulsación** (la primera tiene `t = 0`).
  - `k` = un carácter, `"\b"` (retroceso) o `"\u0017"` (borrar palabra: Ctrl/Alt + Retroceso).
- Los espacios son caracteres como cualquier otro.
- **Modo avanzar en error** (por defecto en pruebas): el cursor avanza aunque el carácter sea incorrecto.
- **Modo bloquear en error** (academia, Typing Rally, opcional): un carácter incorrecto se registra como error, pero el cursor no avanza. Como el error nunca se escribe, **Retroceso y borrar palabra se ignoran** en este modo (solo borrarían letras correctas).
- **Fin de la prueba** (modo palabras/texto): cuando la última posición está escrita **y es correcta**. Si el último carácter es erróneo, los caracteres extra se ignoran (no cuentan) hasta que se borre.

## Definiciones de conteo

| Término | Definición |
|---|---|
| Pulsaciones (`typedKeystrokes`) | Eventos de carácter (no retrocesos). |
| Pulsaciones correctas | Eventos de carácter iguales a `T[pos]` en el momento de escribirse. |
| **Errores** (`errors`) | Eventos de carácter distintos de `T[pos]` en ese momento. Se cuentan **aunque se corrijan después**. |
| Retrocesos (`backspaces`) | Caracteres eliminados, ya sea con Retroceso o con borrar palabra (Ctrl/Alt + Retroceso). |
| **Correcciones** (`corrections`) | Posiciones que tenían un carácter incorrecto, se borraron y después se escribieron correctamente. |
| Caracteres correctos (`correctChars`) | Posiciones del texto final donde `I[i] = T[i]`. |
| Errores no corregidos (`uncorrectedErrors`) | Posiciones del texto final donde `I[i] ≠ T[i]`. |

## Fórmulas

Sea `m = duración en minutos`:
- Modo tiempo: la duración configurada (las pulsaciones posteriores se descartan).
- Modo palabras/texto: `t` de la última pulsación (desde la primera hasta la última).

| Métrica | Fórmula |
|---|---|
| **WPM neto** (velocidad neta) | `(correctChars / 5) / m` |
| **WPM bruto** (velocidad bruta) | `(typedKeystrokes / 5) / m` |
| **CPM** (neto) | `correctChars / m` |
| **CPM bruto** | `typedKeystrokes / m` |
| **Precisión** | `100 × correctKeystrokes / typedKeystrokes` (0 si no hay pulsaciones; un resultado vacío se rechaza) |
| **Consistencia** | Se calcula el WPM bruto de cada segundo completo `s₁…sₙ`. `CV = desviación típica / media`. `consistencia = clamp(100 × (1 − CV), 0, 100)`. Con menos de 2 segundos completos no se calcula (`null`). |
| **Puntuación** | `round(WPM neto × (precisión / 100)²)` |

Todos los valores se redondean a 2 decimales en el resultado (la puntuación es entera).

## Ejemplo verificable

`T = "ab cd"` (5 caracteres). Pulsaciones: `a@0, x@200, \b@400, b@600, ␠@800, c@1000, d@1200`.
- typedKeystrokes = 6, errors = 1 (`x`), correctKeystrokes = 5, backspaces = 1, corrections = 1.
- Texto final `"ab cd"` → correctChars = 5, uncorrectedErrors = 0.
- m = 1.2 s = 0.02 min → WPM neto = (5/5)/0.02 = **50**, WPM bruto = (6/5)/0.02 = **60**, precisión = 5/6 = **83.33 %**.

Este caso está en las pruebas unitarias (`packages/core/test/metrics.test.ts`).

## Estadísticas derivadas por tecla

Para el entrenamiento inteligente, cada pulsación de carácter se atribuye a la tecla **esperada** (`T[pos]`):
- `attempts` += 1; si fue error, `errors` += 1; `latency` = tiempo desde la pulsación anterior.
- Bigramas: par (`T[pos-1]`, `T[pos]`) con la misma atribución.
- Palabras: una palabra del texto cuenta como fallida si alguna de sus posiciones recibió un error.

## Límites de plausibilidad (antitrampas)

| Regla | Acción |
|---|---|
| WPM neto > 300 | Rechazado |
| WPM neto > 220 | Marcado para revisión (no puntúa en rankings) |
| Mediana de intervalos < 25 ms (con ≥ 20 pulsaciones) | Rechazado |
| Desviación típica de intervalos < 3 ms (con ≥ 30 pulsaciones) | Marcado (patrón de bot) |
| Tiempos no crecientes o fuera de la duración | Rechazado |
| Tiempo real de servidor entre emisión y envío < duración − 1 s | Rechazado |
| Sesión ya usada o caducada | Rechazado |
