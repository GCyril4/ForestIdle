type Child = Node | string | null | undefined | false;
type Props = Record<string, string | number | boolean | ((e: Event) => void) | undefined>;

/** Crée un élément. Les fonctions deviennent des écouteurs, le reste des attributs. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k, v);
    else if (k === 'class') el.className = String(v);
    else if (k === 'html') el.innerHTML = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

/** Écrit seulement si la valeur change : évite tout recalcul de mise en page inutile. */
export function setText(el: HTMLElement, text: string): void { if (el.textContent !== text) el.textContent = text; }
export function setClass(el: Element, name: string, on: boolean): void { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); }
export function setVar(el: HTMLElement, name: string, value: string): void { if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value); }
export function setHidden(el: HTMLElement, hidden: boolean): void { if (el.hidden !== hidden) el.hidden = hidden; }

/** Relance une animation CSS. La classe part à la fin : sinon l'animation rejouerait à chaque réaffichage. */
export function replay(el: Element, name: string): void {
  el.classList.remove(name);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(name);
  el.addEventListener('animationend', () => el.classList.remove(name), { once: true });
}
