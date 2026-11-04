import { describe, expect, it } from 'vitest';
import { ROUTE_MESSAGE, resolveParentOrigin, routeMessage, type ParentHints } from '../src/app/embed';

const base: ParentHints = {
  framed: true,
  ancestorOrigin: null,
  referrer: '',
  selfOrigin: 'https://manitype.pedrinidev.com',
  stored: null,
};

describe('origen de la página contenedora', () => {
  it('fuera de un marco no hay a quién avisar', () => {
    expect(resolveParentOrigin({ ...base, framed: false, ancestorOrigin: 'https://pedrinidev.com' })).toBeNull();
  });

  it('prefiere ancestorOrigins, que es exacto', () => {
    expect(resolveParentOrigin({ ...base, ancestorOrigin: 'https://pedrinidev.com', referrer: 'https://otro.test/' })).toBe('https://pedrinidev.com');
  });

  it('sin ancestorOrigins (Firefox) usa el origen del referrer', () => {
    expect(resolveParentOrigin({ ...base, referrer: 'https://pedrinidev.com/' })).toBe('https://pedrinidev.com');
  });

  // Tras recargar el marco por dentro, el referrer pasa a ser la propia
  // ManiType: tomarlo por la página de fuera sería hablarse a sí misma.
  it('un referrer propio no cuenta; se usa lo guardado en la primera carga', () => {
    expect(resolveParentOrigin({ ...base, referrer: 'https://manitype.pedrinidev.com/learn', stored: 'https://pedrinidev.com' })).toBe('https://pedrinidev.com');
  });

  it('sin ninguna pista fiable, calla', () => {
    expect(resolveParentOrigin({ ...base, referrer: 'https://manitype.pedrinidev.com/' })).toBeNull();
    expect(resolveParentOrigin({ ...base, referrer: 'no es una url' })).toBeNull();
    expect(resolveParentOrigin({ ...base, ancestorOrigin: 'null', stored: 'null' })).toBeNull();
  });
});

describe('mensaje de ruta', () => {
  it('lleva la ruta completa —con búsqueda y ancla— y el título', () => {
    expect(routeMessage({ pathname: '/practice', search: '?mode=words', hash: '#x' }, 'Practicar · ManiType')).toEqual({
      type: ROUTE_MESSAGE,
      path: '/practice?mode=words#x',
      title: 'Practicar · ManiType',
    });
  });
});
