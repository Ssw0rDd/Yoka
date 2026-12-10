/**
 * @license
 * Os caminhos marcados com o nome de um ícone vêm do Lucide (lucide-react 1.58.0), licença ISC:
 *
 * Copyright (c) 2026 Lucide Icons and Contributors
 *
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 *
 * Os ícones feather, moon e triangle do Lucide vêm do projeto Feather, licença MIT:
 *
 * Copyright (c) 2013-present Cole Bemis
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

export type No = { d: string; cheio?: true };
export type Forma = { id: string; rotulo: string; nos: readonly No[]; traco?: number };

export const TRACO_FORMA = 2.6;

const LISTA = [
  { id: "coracao", rotulo: "um coração", nos: [{ d: "M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5", cheio: true }] },
  { id: "pulmoes", rotulo: "dois pulmões", nos: [{ d: "M12 3v8" }, { d: "M12 11c-1 1-2.5 1.5-3.5 1.5" }, { d: "M12 11c1 1 2.5 1.5 3.5 1.5" }, { d: "M8.6 6.5C6 6.5 3 11 3 16.5c0 2.7 1.3 3.5 3 3.5 2.6 0 3.5-1.8 3.5-4.5V8c0-1-.4-1.5-.9-1.5Z", cheio: true }, { d: "M15.4 6.5C18 6.5 21 11 21 16.5c0 2.7-1.3 3.5-3 3.5-2.6 0-3.5-1.8-3.5-4.5V8c0-1 .4-1.5.9-1.5Z", cheio: true }] },
  { id: "cerebro", rotulo: "um cérebro", nos: [{ d: "M12 18V5" }, { d: "M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4" }, { d: "M17.598 6.5A3 3 0 1 0 12 5a3 3 0 1 0-5.598 1.5" }, { d: "M17.997 5.125a4 4 0 0 1 2.526 5.77" }, { d: "M18 18a4 4 0 0 0 2-7.464" }, { d: "M19.967 17.483A4 4 0 1 1 12 18a4 4 0 1 1-7.967-.517" }, { d: "M6 18a4 4 0 0 1-2-7.464" }, { d: "M6.003 5.125a4 4 0 0 0-2.526 5.77" }] },
  { id: "olho", rotulo: "um olho", nos: [{ d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" }, { d: "M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0Z", cheio: true }] },
  { id: "osso", rotulo: "um osso", nos: [{ d: "M17 10c.7-.7 1.69 0 2.5 0a2.5 2.5 0 1 0 0-5 .5.5 0 0 1-.5-.5 2.5 2.5 0 1 0-5 0c0 .81.7 1.8 0 2.5l-7 7c-.7.7-1.69 0-2.5 0a2.5 2.5 0 0 0 0 5c.28 0 .5.22.5.5a2.5 2.5 0 1 0 5 0c0-.81-.7-1.8 0-2.5Z", cheio: true }] },
  { id: "dna", rotulo: "uma dupla hélice de DNA", nos: [{ d: "M7 2c0 4 10 6 10 10s-10 6-10 10" }, { d: "M17 2c0 4-10 6-10 10s10 6 10 10" }, { d: "M8.5 4.2h7" }, { d: "M7.6 12h8.8" }, { d: "M8.5 19.8h7" }] },
  { id: "celula", rotulo: "uma célula", nos: [{ d: "M12 2.5c5.8 0 9.5 3.8 9.5 9.2 0 5.8-4 9.8-9.6 9.8C6.3 21.5 2.5 17.6 2.5 12 2.5 6.3 6.3 2.5 12 2.5Z" }, { d: "M9.8 11a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0-6.8 0Z", cheio: true }, { d: "M6.2 15.6c1.2-1.4 3.2-1.4 4.4 0" }, { d: "M7 8h.01" }, { d: "M16.5 16.8h.01" }, { d: "M8.6 5.8h.01" }] },
  { id: "neuronio", rotulo: "um neurônio", nos: [{ d: "M4.5 8.5a3 3 0 1 0 6 0a3 3 0 1 0-6 0Z", cheio: true }, { d: "M5.3 6.3 2.5 3.5" }, { d: "M7.5 5.5V2.5" }, { d: "M4.6 10 2 11.5" }, { d: "M10 6.5l2.5-2" }, { d: "M9.8 10.8c2.4 2.6 5 4.3 8.2 5.2" }, { d: "M18 16l3-1.8" }, { d: "M18 16l2.6 3" }, { d: "M18 16l.4 3.8" }] },
  { id: "virus", rotulo: "um vírus", nos: [{ d: "M12 14.991h.01" }, { d: "M12 22v-3" }, { d: "M12 2v3" }, { d: "M13 22h-2" }, { d: "M13 2h-2" }, { d: "M13.99 10H14" }, { d: "m16.5 19.794-1-1.733" }, { d: "m16.5 4.205-1 1.732" }, { d: "m19.794 16.5-1.732-1" }, { d: "m19.794 7.5-1.732 1" }, { d: "M2 12h3" }, { d: "M2 13v-2" }, { d: "M22 12h-3" }, { d: "M22 13v-2" }, { d: "m4.206 16.5 1.732-1" }, { d: "m4.206 7.5 1.732 1" }, { d: "m7.5 19.794 1-1.733" }, { d: "m7.5 4.205 1 1.732" }, { d: "M9 12h.01" }, { d: "M5 12a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z" }] },
  { id: "folha", rotulo: "uma folha", nos: [{ d: "M11 20a10 10 0 0010-10 25.9 25.9 0 00-1.04-7.281 1 1 0 00-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0011 20", cheio: true }, { d: "M2 21a5 5 0 012.911-4.544C7.613 15.212 8.351 15.24 11 13" }] },
  { id: "broto", rotulo: "um broto", nos: [{ d: "M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3" }, { d: "M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4" }, { d: "M5 21h14" }] },
  { id: "microscopio", rotulo: "um microscópio", nos: [{ d: "M6 18h8" }, { d: "M3 22h18" }, { d: "M14 22a7 7 0 1 0 0-14h-1" }, { d: "M9 14h2" }, { d: "M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z" }, { d: "M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3" }] },
  { id: "atomo", rotulo: "um átomo", nos: [{ d: "M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0Z", cheio: true }, { d: "M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9-4.54-4.52-9.87-6.54-11.9-4.5-2.04 2.03-.02 7.36 4.5 11.9 4.54 4.52 9.87 6.54 11.9 4.5Z" }, { d: "M15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9-2.03-2.04-7.36-.02-11.9 4.5-4.52 4.54-6.54 9.87-4.5 11.9 2.03 2.04 7.36.02 11.9-4.5Z" }] },
  { id: "ima", rotulo: "um ímã", nos: [{ d: "m12 15 4 4" }, { d: "M2.352 10.648a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l6.029-6.029a1 1 0 1 1 3 3l-6.029 6.029a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l6.365-6.367A1 1 0 0 0 8.716 4.282z" }, { d: "m5 8 4 4" }] },
  { id: "raio", rotulo: "um raio", nos: [{ d: "M15.914 4a1.5 1.5 0 00-2.474-1.561l-9 9A1.5 1.5 0 005.5 14h4.002a.5.5 0 01.471.666L8.086 20a1.5 1.5 0 002.475 1.56l9-9A1.5 1.5 0 0018.5 10h-3.997a.5.5 0 01-.472-.667z", cheio: true }] },
  { id: "lampada", rotulo: "uma lâmpada", nos: [{ d: "M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" }, { d: "M9 18h6" }, { d: "M10 22h4" }] },
  { id: "onda", rotulo: "uma onda", nos: [{ d: "M2 12c1.7-5.5 3.3-5.5 5 0s3.3 5.5 5 0 3.3-5.5 5 0 3.3 5.5 5 0" }] },
  { id: "termometro", rotulo: "um termômetro", nos: [{ d: "M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z" }] },
  { id: "lente", rotulo: "uma lente", nos: [{ d: "M13.433 2a1 1 0 0 1 .824.448 18 18 0 0 1 0 19.104 1 1 0 0 1-.824.448h-2.866a1 1 0 0 1-.824-.448 18 18 0 0 1 0-19.104A1 1 0 0 1 10.567 2z", cheio: true }] },
  { id: "sol", rotulo: "um sol", nos: [{ d: "M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0Z", cheio: true }, { d: "M12 2v2" }, { d: "M12 20v2" }, { d: "m4.93 4.93 1.41 1.41" }, { d: "m17.66 17.66 1.41 1.41" }, { d: "M2 12h2" }, { d: "M20 12h2" }, { d: "m6.34 17.66-1.41 1.41" }, { d: "m19.07 4.93-1.41 1.41" }] },
  { id: "lua", rotulo: "uma lua", nos: [{ d: "M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401", cheio: true }] },
  { id: "terra", rotulo: "um globo terrestre", nos: [{ d: "M21.54 15H17a2 2 0 0 0-2 2v4.54" }, { d: "M7 3.34V5a3 3 0 0 0 3 3a2 2 0 0 1 2 2c0 1.1.9 2 2 2a2 2 0 0 0 2-2c0-1.1.9-2 2-2h3.17" }, { d: "M11 21.95V18a2 2 0 0 0-2-2a2 2 0 0 1-2-2v-1a2 2 0 0 0-2-2H2.05" }, { d: "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z" }] },
  { id: "saturno", rotulo: "Saturno", nos: [{ d: "M6.6 12a5.4 5.4 0 1 0 10.8 0a5.4 5.4 0 1 0-10.8 0Z", cheio: true }, { d: "M2.56 16.81A10.6 3.4 -27 1 0 21.44 7.19A10.6 3.4 -27 1 0 2.56 16.81Z" }] },
  { id: "orbita", rotulo: "uma órbita", nos: [{ d: "M20.341 6.484A10 10 0 0 1 10.266 21.85" }, { d: "M3.659 17.516A10 10 0 0 1 13.74 2.152" }, { d: "M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0Z", cheio: true }, { d: "M17 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z", cheio: true }, { d: "M3 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z", cheio: true }] },
  { id: "foguete", rotulo: "um foguete", nos: [{ d: "M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" }, { d: "M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09" }, { d: "M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2z" }, { d: "M9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05" }] },
  { id: "montanha", rotulo: "uma montanha", nos: [{ d: "m8 3 4 8 5-5 5 15H2L8 3z" }] },
  { id: "chuva", rotulo: "uma nuvem de chuva", nos: [{ d: "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" }, { d: "M16 14v6" }, { d: "M8 14v6" }, { d: "M12 16v6" }] },
  { id: "tempestade", rotulo: "uma nuvem com raio", nos: [{ d: "M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973" }, { d: "m13 12-3 5h4l-3 5" }] },
  { id: "tornado", rotulo: "um tornado", nos: [{ d: "M21 4H3" }, { d: "M18 8H6" }, { d: "M19 12H9" }, { d: "M16 16h-6" }, { d: "M11 20H9" }] },
  { id: "floco", rotulo: "um floco de neve", nos: [{ d: "m10 20-1.25-2.5L6 18" }, { d: "M10 4 8.75 6.5 6 6" }, { d: "m14 20 1.25-2.5L18 18" }, { d: "m14 4 1.25 2.5L18 6" }, { d: "m17 21-3-6h-4" }, { d: "m17 3-3 6 1.5 3" }, { d: "M2 12h6.5L10 9" }, { d: "m20 10-1.5 2 1.5 2" }, { d: "M22 12h-6.5L14 15" }, { d: "m4 10 1.5 2L4 14" }, { d: "m7 21 3-6-1.5-3" }, { d: "m7 3 3 6h4" }] },
  { id: "gota", rotulo: "uma gota", nos: [{ d: "M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z", cheio: true }] },
  { id: "chama", rotulo: "uma chama", nos: [{ d: "M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4", cheio: true }] },
  { id: "frasco", rotulo: "um frasco de laboratório", nos: [{ d: "M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2" }, { d: "M6.453 15h11.094" }, { d: "M8.5 2h7" }] },
  { id: "tubo", rotulo: "um tubo de ensaio", nos: [{ d: "M14.5 2v17.5c0 1.4-1.1 2.5-2.5 2.5c-1.4 0-2.5-1.1-2.5-2.5V2" }, { d: "M8.5 2h7" }, { d: "M14.5 16h-5" }] },
  { id: "hexagono", rotulo: "um hexágono", nos: [{ d: "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" }] },
  { id: "triangulo", rotulo: "um triângulo", nos: [{ d: "M13.73 4a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" }] },
  { id: "piramide", rotulo: "uma pirâmide", nos: [{ d: "M2.5 16.88a1 1 0 0 1-.32-1.43l9-13.02a1 1 0 0 1 1.64 0l9 13.01a1 1 0 0 1-.32 1.44l-8.51 4.86a2 2 0 0 1-1.98 0Z" }, { d: "M12 2v20" }] },
  { id: "cone", rotulo: "um cone", nos: [{ d: "m20.9 18.55-8-15.98a1 1 0 0 0-1.8 0l-8 15.98" }, { d: "M3 19a9 3 0 1 0 18 0a9 3 0 1 0 -18 0Z" }] },
  { id: "cilindro", rotulo: "um cilindro", nos: [{ d: "M3 5a9 3 0 1 0 18 0a9 3 0 1 0 -18 0Z" }, { d: "M3 5v14a9 3 0 0 0 18 0V5" }] },
  { id: "cubo", rotulo: "um cubo", nos: [{ d: "M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" }, { d: "m3.3 7 8.7 5 8.7-5" }, { d: "M12 22V12" }] },
  { id: "parabola", rotulo: "uma parábola", nos: [{ d: "M2.5 14h19" }, { d: "M5 4Q12 36 19 4" }] },
  { id: "grafico", rotulo: "um gráfico subindo", nos: [{ d: "M16 7h6v6" }, { d: "m22 7-8.5 8.5-5-5L2 17" }] },
  { id: "coroa", rotulo: "uma coroa", nos: [{ d: "M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z" }, { d: "M5 21h14" }] },
  { id: "balanca", rotulo: "uma balança", nos: [{ d: "M12 3v18" }, { d: "m19 8 3 8a5 5 0 0 1-6 0zV7" }, { d: "M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1" }, { d: "m5 8 3 8a5 5 0 0 1-6 0zV7" }, { d: "M7 21h10" }] },
  { id: "navio", rotulo: "um navio", nos: [{ d: "M12 2v2" }, { d: "M12 9.189V13" }, { d: "M19 12V6a2 2 0 00-2-2H7a2 2 0 00-2 2v6" }, { d: "M19.38 19A11.6 11.6 0 0021 13l-8.188-3.639a2 2 0 00-1.624 0L3 13.001a11.6 11.6 0 002.81 7.76" }, { d: "M2 20c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" }] },
  { id: "fabrica", rotulo: "uma fábrica", nos: [{ d: "M12 16h.01" }, { d: "M16 16h.01" }, { d: "M3 19a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5a.5.5 0 0 0-.769-.422l-4.462 2.844A.5.5 0 0 1 15 10.5v-2a.5.5 0 0 0-.769-.422L9.77 10.922A.5.5 0 0 1 9 10.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z" }, { d: "M8 16h.01" }] },
  { id: "ampulheta", rotulo: "uma ampulheta", nos: [{ d: "M5 22h14" }, { d: "M5 2h14" }, { d: "M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" }, { d: "M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" }] },
  { id: "pena", rotulo: "uma pena", nos: [{ d: "M14.086 18.412A2 2 0 0112.67 19H5v-7.672a2 2 0 01.586-1.414L11.75 3.75a6 6 0 118.49 8.49z" }, { d: "M16 8 2 22" }, { d: "M17.488 15H9" }] },
  { id: "templo", rotulo: "um templo", nos: [{ d: "M10 18v-7" }, { d: "M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z" }, { d: "M14 18v-7" }, { d: "M18 18v-7" }, { d: "M3 22h18" }, { d: "M6 18v-7" }] },
] as const satisfies readonly Forma[];

export type IdForma = (typeof LISTA)[number]["id"];

export const IDS_FORMA: readonly IdForma[] = LISTA.map((forma) => forma.id);

export const FORMAS: ReadonlyMap<IdForma, Forma> = new Map<IdForma, Forma>(LISTA.map((forma) => [forma.id, forma]));

export function formaValida(bruto: unknown): IdForma | null {
  if (typeof bruto !== "string" || bruto.length > 64) return null;
  const chave = bruto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, "-");
  if (!/^[a-z-]{2,24}$/.test(chave)) return null;
  return FORMAS.has(chave as IdForma) ? (chave as IdForma) : null;
}
