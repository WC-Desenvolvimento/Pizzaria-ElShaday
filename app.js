'use strict';
/* ---------- dados ---------- */
const $ = (s, p = document) => p.querySelector(s), $$ = (s, p = document) => [...p.querySelectorAll(s)];
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const ler = (k, d) => { try { const v = JSON.parse(localStorage.getItem('pz-' + k)); return v ?? d; } catch { return d; } };
const gravar = (k, v) => { try { localStorage.setItem('pz-' + k, JSON.stringify(v)); } catch {} };
const PADRAO = { nome: 'Dona Brasa', zap: '', taxa: 3, tent: 80, tret: 45, abre: '18:00', fecha: '23:40', cidade: 'Piraju/SP', meio: 'maior', logo: '', logoF: 'q', logoT: 88 };
let cfg = { ...PADRAO, ...ler('cfg', {}) }, over = ler('over', {}), pedidos = ler('pedidos', []), sacola = ler('sacola', []), eu = ler('eu', { ids: [] });
const POR = Object.fromEntries(CARDAPIO.map(i => [i.id, i]));
const item = id => { const b = POR[id]; return b && { ...b, ...(over[id] || {}) }; };
const ehPizza = i => i.c === 'pizzas' || i.c === 'doces';
const img = f => `img/${f}.webp`;
const CATS = { pizzas: 'Pizzas', doces: 'Pizzas doces', esfihas: 'Esfihas', combos: 'Combos', batatas: 'Batatas recheadas', bebidas: 'Bebidas' };
const FILT = { frango: 'Com frango', calabresa: 'Com calabresa', carne: 'Com carne ou costela', bacon: 'Com bacon', queijo: 'Mais queijo', 'sem carne': 'Sem carne', doce: 'Doces' };
const PASSOS = { novo: 'Pedido recebido', preparo: 'No forno', saiu: 'Saiu para entrega', pronto: 'Pronto para retirar', fim: 'Entregue', cancelado: 'Cancelado' };

/* ---------- pedidos ao vivo: mesmo aparelho pelo navegador; vários aparelhos pelo banco, quando existir ---------- */
let banco = null;
const chavePed = p => pedidos.findIndex(x => x.id === p.id);
function guardaPedido(p) {
  const i = chavePed(p); if (i < 0) pedidos.push(p); else pedidos[i] = p;
  pedidos = pedidos.slice(-200); gravar('pedidos', pedidos);
  if (banco) banco.doc('pedidos/' + p.id).set(p).catch(() => avisa('Sem conexão: o pedido ficou só neste aparelho.'));
  redesenha();
}
function guardaLoja() { gravar('cfg', cfg); gravar('over', over); if (banco) { banco.doc('loja/cfg').set(cfg).catch(() => {}); banco.doc('loja/cardapio').set({ itens: over }).catch(() => {}); } aplicaCfg(); lista(); }
addEventListener('storage', e => {
  if (e.key === 'pz-pedidos') { const antes = novos(); pedidos = ler('pedidos', []); if (novos() > antes) toca(); redesenha(); }
  if (e.key === 'pz-cfg' || e.key === 'pz-over') { cfg = { ...PADRAO, ...ler('cfg', {}) }; over = ler('over', {}); aplicaCfg(); lista(); }
});
(async () => {
  try { banco = window.claude?.use ? await window.claude.use('db') : null; } catch { banco = null; }
  if (!banco) return;
  let primeira = true;
  banco.collection('pedidos').onSnapshot(s => {
    const antes = novos(), vindos = s.docs.map(d => ({ ...d.data() })).filter(p => p && p.id && Array.isArray(p.itens));
    const m = new Map(pedidos.map(p => [p.id, p])); vindos.forEach(p => m.set(p.id, p));
    if (!s.metadata?.fromCache) { ler('sinc', []).forEach(id => { if (!vindos.some(p => p.id === id)) m.delete(id); }); gravar('sinc', vindos.map(p => p.id)); } // apagado em outro aparelho
    pedidos = [...m.values()].sort((a, b) => a.quando - b.quando); gravar('pedidos', pedidos);
    if (!primeira && novos() > antes) toca(); primeira = false; redesenha();
  }, () => {});
  banco.doc('loja/cfg').onSnapshot(s => { if (s.exists) { cfg = { ...PADRAO, ...s.data() }; gravar('cfg', cfg); aplicaCfg(); } }, () => {});
  banco.doc('loja/cardapio').onSnapshot(s => { if (s.exists) { over = { ...(s.data().itens || {}) }; gravar('over', over); lista(); } }, () => {});
})();
const hoje = p => new Date(p.quando).toDateString() === new Date().toDateString();
const novos = () => pedidos.filter(p => p.st === 'novo').length;

/* ---------- utilidades ---------- */
let tAviso; function avisa(t) { const a = $('#aviso'); (dlg.open ? dlg : document.body).append(a); a.textContent = t; a.classList.add('on'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('on'), 2600); }
let som = false, ctx; function toca() {
  if (!som || !ctx) return;
  [0, .22, .44, 1.1, 1.32, 1.54].forEach((t, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), c = ctx.currentTime + t; o.frequency.value = [784, 988, 1319][i % 3]; o.type = 'triangle'; g.gain.setValueAtTime(.0001, c); g.gain.exponentialRampToValueAtTime(.45, c + .02); g.gain.exponentialRampToValueAtTime(.0001, c + .4); o.connect(g).connect(ctx.destination); o.start(c); o.stop(c + .42); });
}
const fone = t => { const d = String(t || '').replace(/\D/g, ''); return d.length === 10 || d.length === 11 ? '55' + d : d; };
const zap = (n, txt) => 'https://wa.me/' + fone(n) + '?text=' + encodeURIComponent(txt);
const pz = (a, b, cls = '') => `<div class="pz ${b ? 'meia' : ''} ${cls}"><i style="background-image:url(${img(a)})"></i><i style="background-image:url(${img(b || a)})"></i></div>`;
const somaAd = l => (l.ad || []).reduce((s, n) => s + (ADICIONAIS[n] || 0), 0);
const extra = l => [(l.ad || []).length ? '+ ' + l.ad.join(', ') : '', l.obs ? 'Obs.: ' + l.obs : ''].filter(Boolean);
const tempo = m => { m = Number(m) || 0; return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`; };
const precoDe = l => { if (!l.id) return l.v; const a = item(l.id); if (!a) return l.v; if (!ehPizza(a)) return a.p + somaAd(l); const b = l.id2 && item(l.id2), k = l.tam; return b ? (cfg.meio === 'media' ? Math.round((a[k] + b[k]) * 50) / 100 : Math.max(a[k], b[k])) : a[k]; };
const nomeDe = l => { const a = item(l.id); if (!ehPizza(a)) return (a.c === 'esfihas' ? 'Esfiha ' : '') + a.n; const b = l.id2 && item(l.id2); return `Pizza ${l.tam === 'g' ? 'grande' : 'broto'} ${b ? `½ ${a.n} + ½ ${b.n}` : a.n}`; };
const fotoDe = l => { const a = item(l.id), b = l.id2 && item(l.id2); return a.f.startsWith('r-') ? pz(a.f, b && b.f) : `<img src="${img(a.f)}" alt="">`; };
const soma = its => its.reduce((s, l) => s + l.v * l.q, 0);
const temAlcool = () => sacola.some(l => POR[l.id]?.a);

function textoPedido(p) {
  return [`*Pedido nº ${p.num} - ${cfg.nome}*`, `${p.nome} - ${p.fone}`, '', ...p.itens.map(l => `${l.q}x ${l.nome}  ${brl(l.v * l.q)}${extra(l).map(x => `\n   ${x}`).join('')}`), '',
    p.entrega ? `*Entrega:* ${p.end}` : '*Retirada no balcão*', p.entrega ? `Taxa de entrega: ${brl(p.taxa)}` : null, `*Total: ${brl(p.total)}*`,
    `*Pagamento:* ${p.pag}${p.troco ? ` (troco para ${brl(p.troco)})` : ''}`, p.obs ? `*Observação:* ${p.obs}` : null].filter(x => x !== null).join('\n');
}
function textoCliente(p) {
  const f = { novo: 'Recebemos o seu pedido e já vamos confirmar.', preparo: `Seu pedido foi aceito e já está sendo preparado.${p.tempo ? ` Tempo médio: ${tempo(p.tempo)}.` : ''}`, saiu: 'Seu pedido saiu para entrega!', pronto: 'Seu pedido está pronto para retirar!', fim: 'Pedido finalizado. Obrigado pela preferência!', cancelado: 'Não conseguimos atender o seu pedido agora. Podemos conversar por aqui?' }[p.st];
  return `Olá, ${p.nome.split(' ')[0]}! ${f}\n\n${textoPedido(p)}`;
}

/* ---------- site do cliente ---------- */
const logoOk = l => typeof l === 'string' && /^data:image\/(webp|png|jpeg);base64,[\w+/=]+$/.test(l) && l.length < 200000 ? l : '';
function aplicaCfg() {
  const lg = logoOk(cfg.logo);
  $$('[data-nome]').forEach(e => { e.textContent = cfg.nome; if (lg) { const i = new Image(); i.src = lg; i.alt = ''; i.className = cfg.logoF === 'r' ? 'red' : ''; i.style.setProperty('--t', Math.min(180, Math.max(56, Number(cfg.logoT) || 88)) + 'px'); e.prepend(i); } }); document.title = `${cfg.nome}: pedido online`;
  const m = s => { const [h, n] = String(s).split(':').map(Number); return h * 60 + (n || 0); }, d = new Date(), a = d.getHours() * 60 + d.getMinutes(), i = m(cfg.abre), f = m(cfg.fecha);
  const ok = f > i ? a >= i && a < f : a >= i || a < f, h = s => s.replace(':', 'h').replace(/h00$/, 'h');
  $('#aberto').textContent = ok ? `Aberto agora, até ${h(cfg.fecha)}` : `Fechado agora. Abre às ${h(cfg.abre)}`; $('#aberto').classList.toggle('nao', !ok);
  $('#rodape').textContent = `${cfg.cidade}. Pedidos das ${h(cfg.abre)} às ${h(cfg.fecha)}.`;
}
let cat = 'pizzas', filtro = '', busca = '', quantos = 16;
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const visiveis = () => { const q = norm(busca).split(/\s+/).filter(Boolean); return CARDAPIO.filter(i => (q.length ? q.every(p => norm(`${CATS[i.c]} ${i.n} ${i.d}`).includes(p)) : i.c === cat) && (!filtro || i.t.includes(filtro))); };
function cartao({ id }, n) {
  const i = item(id), p = ehPizza(i), r = i.f.startsWith('r-');
  return `<button class="item ${i.off ? 'fora' : ''}" data-item="${id}" ${i.off ? 'disabled' : ''}><img class="foto ${r ? 'red' : ''}" src="${img(i.f)}" alt="" loading="lazy" width="480" height="480" ${r ? `style="rotate:${n * 47 % 360}deg"` : ''}>
  <h3>${esc(i.n)}</h3>${i.d ? `<p>${esc(i.d)}</p>` : ''}<span class="pre"><span>${i.off ? 'Esgotado hoje' : p ? `${brl(i.b)}<small>grande ${brl(i.g)}</small>` : brl(i.p)}</span><span class="add" aria-hidden="true">+</span></span></button>`;
}
function lista() {
  const v = visiveis();
  $('#cats').innerHTML = Object.entries(CATS).map(([k, n]) => `<button role="tab" data-cat="${k}" aria-selected="${!busca && k === cat}">${n}</button>`).join('');
  const base = busca ? CARDAPIO : CARDAPIO.filter(i => i.c === cat), fs = Object.keys(FILT).filter(f => cat !== 'doces' && base.some(i => i.t.includes(f)));
  $('#filtros').innerHTML = fs.map(f => `<button data-filtro="${f}" aria-pressed="${f === filtro}">${FILT[f]}</button>`).join('');
  $('#conta').textContent = v.length ? `${v.length} ${v.length === 1 ? 'opção' : 'opções'}` : 'Nada encontrado. Tente outro ingrediente, como frango ou bacon.';
  $('#grade').innerHTML = v.slice(0, quantos).map(cartao).join('');
  $('#mais').hidden = v.length <= quantos; $('#mais').textContent = `Mostrar mais ${Math.min(24, v.length - quantos)}`;
}
const DEST = ['p-calabresa', 'p-portuguesa', 'p-frango-catupiry-original', 'p-marguerita', 'p-peperone', 'p-5-queijos', 'p-champignon-c-bacon', 'p-sensacao', 'p-romeu-e-julieta'];
function destaques() { $('#trilho').innerHTML = DEST.map(item).filter(Boolean).map((i, n) => `<button data-item="${i.id}">${pz(i.f)}<strong>${esc(i.n)}</strong><span class="peq">a partir de ${brl(i.b)}</span></button>`).join(''); }
function contaSacola() { const n = sacola.reduce((s, l) => s + l.q, 0); $('#nsac').textContent = n ? n : ''; gravar('sacola', sacola); }

/* ---------- janelas ---------- */
const dlg = $('#dlg'); let tela = null;
function abre(html, estreita) { $('#dcorpo').innerHTML = `<button class="fecha" aria-label="Fechar" data-fecha>×</button>` + html; dlg.classList.toggle('est', !!estreita); if (!dlg.open) { dlg.showModal(); dlg.scrollTop = 0; } }
const fecha = () => { tela = null; dlg.close(); };
dlg.addEventListener('click', e => { if (e.target === dlg) fecha(); }); dlg.addEventListener('close', () => { tela = null; document.body.append($('#aviso')); });

let mt; // pizza em montagem
function montar(id) { mt = { id: id || 'p-calabresa', id2: null, tam: 'g', meio: false, alvo: 1, q: 1, obs: '', busca: '' }; if (!id) { mt.meio = true; mt.id2 = 'p-frango-catupiry-original'; mt.alvo = 2; } tela = 'montar'; abre(htmlMontar()); listaSab(); }
function htmlMontar() {
  const a = item(mt.id), b = mt.meio && mt.id2 ? item(mt.id2) : null, v = precoDe({ ...mt, id2: b && mt.id2 });
  return `<h2 id="dtit">Monte sua pizza</h2><div class="monta"><div class="lado"><div id="mpz">${pz(a.f, b && b.f, mt.tam === 'b' ? 'media' : '')}</div><p><strong>${esc(b ? `½ ${a.n} + ½ ${b.n}` : a.n)}</strong></p><p class="peq">${b ? '' : esc(a.d)}</p></div><div>
  <fieldset><legend>Tamanho</legend><div class="seg"><label><input type="radio" name="tam" value="b" ${mt.tam === 'b' ? 'checked' : ''}>Broto</label><label><input type="radio" name="tam" value="g" ${mt.tam === 'g' ? 'checked' : ''}>Grande</label></div></fieldset>
  <fieldset><legend>Sabores</legend><div class="seg"><label><input type="radio" name="meio" value="0" ${mt.meio ? '' : 'checked'}>Um sabor</label><label><input type="radio" name="meio" value="1" ${mt.meio ? 'checked' : ''}>Meio a meio</label></div>
  ${mt.meio ? `<div class="met" style="margin-top:8px"><button data-alvo="1" aria-pressed="${mt.alvo === 1}"><small>Metade esquerda</small>${esc(a.n)}</button><button data-alvo="2" aria-pressed="${mt.alvo === 2}"><small>Metade direita</small>${b ? esc(b.n) : 'Escolher sabor'}</button></div><p class="peq" style="margin-top:8px">${cfg.meio === 'media' ? 'Vale a média do preço dos dois sabores.' : 'Vale o preço do sabor de maior valor.'}</p>` : ''}</fieldset>
  <label for="msab"><b>${mt.meio ? `Trocar a metade ${mt.alvo === 1 ? 'esquerda' : 'direita'}` : 'Trocar o sabor'}</b></label><input id="msab" type="search" placeholder="Buscar sabor ou ingrediente" value="${esc(mt.busca)}" autocomplete="off" style="margin-top:8px"><div class="lista" id="mlista"></div>
  <label style="display:block;margin-top:16px"><b>Observação</b><input id="mobs" maxlength="140" placeholder="Ex.: sem cebola" value="${esc(mt.obs)}" style="margin-top:6px"></label></div></div>
  <div class="pe"><div class="qt"><button data-mq="-1" aria-label="Diminuir">−</button><output>${mt.q}</output><button data-mq="1" aria-label="Aumentar">+</button></div><button class="bt" data-poe ${mt.meio && !b ? 'disabled' : ''}>Adicionar ${brl(v * mt.q)}</button></div>`;
}
function listaSab() {
  const q = norm(mt.busca), at = mt.alvo === 2 && mt.meio ? mt.id2 : mt.id;
  const v = CARDAPIO.filter(i => ehPizza(i) && !item(i.id).off && (!q || norm(i.n + ' ' + i.d).includes(q)));
  $('#mlista').innerHTML = v.map(x => { const i = item(x.id); return `<button data-sab="${i.id}" class="${i.id === at ? 'on' : ''}"><img src="${img(i.f)}" alt="" loading="lazy"><span>${esc(i.n)}<small>${esc(i.d)}</small></span><b>${brl(i[mt.tam])}</b></button>`; }).join('') || '<p class="peq" style="padding:12px">Nenhum sabor com esse nome.</p>';
}
function refaz(foco) { const r = dlg.scrollTop, l = $('#mlista')?.scrollTop; abre(htmlMontar()); listaSab(); dlg.scrollTop = r; if (l) $('#mlista').scrollTop = l; if (foco) $(foco)?.focus({ preventScroll: true }); }

let um;
function abreItem(id) { const i = item(id); if (!i || i.off) return; if (ehPizza(i)) return montar(id); um = { id, q: 1, obs: '', ad: [] }; tela = 'item'; htmlItem(); }
function htmlItem() { const i = item(um.id); abre(`<h2 id="dtit">${esc(nomeDe(um))}</h2><img src="${img(i.f)}" alt="" style="width:min(100%,320px);display:block;margin:18px auto;border-radius:${i.f.startsWith('r-') ? '50%' : '20px'}"><p>${esc(i.d)}</p>${i.c === 'esfihas' ? `<details class="adic" ${um.aberto ? 'open' : ''}><summary>Adicionais${um.ad.length ? ` (${um.ad.length})` : ''}</summary><div>${Object.entries(ADICIONAIS).map(([n, v]) => `<label><input type="checkbox" data-ad="${n}" ${um.ad.includes(n) ? 'checked' : ''}><span>${n}</span><b>${v ? '+ ' + brl(v) : 'grátis'}</b></label>`).join('')}</div></details>` : ''}<label style="display:block;margin-top:16px"><b>Observação</b><input id="mobs" maxlength="140" value="${esc(um.obs)}" style="margin-top:6px"></label><div class="pe"><div class="qt"><button data-uq="-1" aria-label="Diminuir">−</button><output>${um.q}</output><button data-uq="1" aria-label="Aumentar">+</button></div><button class="bt" data-poeum>Adicionar ${brl(precoDe(um) * um.q)}</button></div>`, true); }
function poe(l) { l = { id: l.id, id2: l.meio === false ? null : l.id2 || null, tam: l.tam || null, q: l.q, obs: l.obs.trim(), ad: [...(l.ad || [])].sort() }; const j = sacola.find(x => x.id === l.id && x.id2 === l.id2 && x.tam === l.tam && x.obs === l.obs && String(x.ad || '') === String(l.ad)); if (j) j.q += l.q; else sacola.push(l); contaSacola(); fecha(); avisa('Adicionado à sacola'); }

const limpa = () => { sacola = sacola.filter(l => item(l.id) && !item(l.id).off && (!l.id2 || (item(l.id2) && !item(l.id2).off))); sacola.forEach(l => l.v = precoDe(l)); contaSacola(); };
function verSacola() {
  tela = 'sacola'; limpa();
  abre(sacola.length ? `<h2 id="dtit">Sua sacola</h2><ul class="linhas">${sacola.map((l, n) => `<li>${fotoDe(l)}<span>${esc(nomeDe(l))}${extra(l).map(x => `<small>${esc(x)}</small>`).join('')}</span><b>${brl(l.v * l.q)}</b><div class="qt"><button data-sq="${n},-1" aria-label="Diminuir">−</button><output>${l.q}</output><button data-sq="${n},1" aria-label="Aumentar">+</button></div></li>`).join('')}</ul><div class="pe"><button class="bt2" data-fecha>Escolher mais</button><button class="bt" data-fechar>Continuar ${brl(soma(sacola))}</button></div>`
    : `<h2 id="dtit">Sua sacola está vazia</h2><p style="margin:14px 0 22px">Escolha um sabor no cardápio ou monte uma pizza meio a meio.</p><button class="bt" data-montar>Montar minha pizza</button>`, true);
}
function fechar() {
  tela = 'fechar'; limpa(); const f = eu, ent = f.entrega !== false;
  abre(`<h2 id="dtit">Fechar pedido</h2><form id="ffecha" novalidate style="margin-top:18px"><fieldset><legend>Como prefere receber?</legend><div class="seg"><label><input type="radio" name="entrega" value="1" ${ent ? 'checked' : ''}><span>Entrega<small>cerca de ${tempo(cfg.tent)}</small></span></label><label><input type="radio" name="entrega" value="0" ${ent ? '' : 'checked'}><span>Retirar no balcão<small>cerca de ${tempo(cfg.tret)}</small></span></label></div></fieldset>
  <div class="campos"><label class="m">Seu nome<input name="nome" autocomplete="name" value="${esc(f.nome)}"></label><label class="m">WhatsApp com DDD<input name="fone" type="tel" inputmode="tel" autocomplete="tel" value="${esc(f.fone)}"></label>
  <label class="g so">Rua<input name="rua" autocomplete="address-line1" value="${esc(f.rua)}"></label><label class="p so">Número<input name="numero" value="${esc(f.numero)}"></label><label class="m so">Bairro<input name="bairro" value="${esc(f.bairro)}"></label><label class="m so">Referência<input name="ref" value="${esc(f.ref)}"></label>
  <label class="m">Pagamento<select name="pag"><option>Pix</option><option>Cartão de crédito</option><option>Cartão de débito</option><option>Dinheiro</option></select></label><label class="m" id="ltroco" hidden>Troco para quanto?<input name="troco" inputmode="decimal" placeholder="Ex.: 100"></label><label>Observação do pedido<input name="obs" maxlength="200"></label></div>
  ${temAlcool() ? '<label class="chk"><input type="checkbox" name="adulto">Tenho 18 anos ou mais (há bebida alcoólica no pedido)</label>' : ''}
  <dl class="tot" id="ftot"></dl><p class="peq" style="margin-top:12px">Demonstração: este pedido é um teste e não será entregue.</p><p class="erro" id="ferro" role="alert"></p><div class="pe"><button type="button" class="bt2" data-sacola>Voltar</button><button class="bt">Enviar pedido</button></div></form>`, true); totais();
}
function totais() {
  const f = $('#ffecha'), ent = f.entrega.value === '1', s = soma(sacola), t = ent ? Number(cfg.taxa) : 0;
  $$('.so', f).forEach(e => e.hidden = !ent); $('#ltroco').hidden = f.pag.value !== 'Dinheiro';
  $('#ftot').innerHTML = `<div><dt>Itens</dt><dd>${brl(s)}</dd></div>${ent ? `<div><dt>Entrega</dt><dd>${brl(t)}</dd></div>` : ''}<div class="t"><dt>Total</dt><dd>${brl(s + t)}</dd></div>`; return { ent, s, t };
}
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const proxNum = () => Math.max(100, ...pedidos.map(p => p.num || 0)) + 1;
dlg.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target; if (f.id !== 'ffecha') return; const v = n => (f[n]?.value || '').trim(), { ent, s, t } = totais();
  const troco = Number(v('troco').replace(/[^\d,]/g, '').replace(',', '.')) || 0;
  const falta = !v('nome') ? ['nome', 'Escreva o seu nome.'] : fone(v('fone')).length < 12 ? ['fone', 'Confira o WhatsApp: precisa do DDD e do número completo.'] : ent && !v('rua') ? ['rua', 'Escreva a rua da entrega.'] : ent && !v('numero') ? ['numero', 'Escreva o número da casa.'] : ent && !v('bairro') ? ['bairro', 'Escreva o bairro.'] : v('pag') === 'Dinheiro' && troco && troco < s + t ? ['troco', `O troco precisa ser para um valor maior que ${brl(s + t)}.`] : f.adulto && !f.adulto.checked ? ['adulto', 'Bebida alcoólica só para maiores de 18 anos. Marque a confirmação ou tire a bebida.'] : null;
  if (falta) { $('#ferro').textContent = falta[1]; f[falta[0]].focus(); return; }
  eu = { ...eu, nome: v('nome'), fone: v('fone'), entrega: ent, ...(ent ? { rua: v('rua'), numero: v('numero'), bairro: v('bairro'), ref: v('ref') } : {}) };
  const p = { id: novoId(), num: proxNum(), quando: Date.now(), st: 'novo', nome: eu.nome, fone: eu.fone, entrega: ent, end: ent ? `${eu.rua}, ${eu.numero}, ${eu.bairro}${eu.ref ? ` (${eu.ref})` : ''}` : '', taxa: t, total: s + t, pag: v('pag'), tempo: ent ? cfg.tent : cfg.tret, troco: v('pag') === 'Dinheiro' ? troco : 0, obs: v('obs'), itens: sacola.map(l => ({ ...l, nome: nomeDe(l) })) };
  eu.ids = [...(eu.ids || []), p.id].slice(-30); gravar('eu', eu); sacola = []; contaSacola(); guardaPedido(p); acompanha(p.id);
});
let vendo;
function acompanha(id) {
  tela = 'acompanha'; vendo = id; const p = pedidos.find(x => x.id === id); if (!p) return fecha();
  const seq = ['novo', 'preparo', p.entrega ? 'saiu' : 'pronto', 'fim'], at = seq.indexOf(p.st);
  abre(`<h2 id="dtit">${p.st === 'cancelado' ? 'Pedido cancelado' : `Pedido nº ${p.num} enviado`}</h2>${p.st === 'cancelado' ? '<p style="margin:14px 0">A pizzaria não conseguiu atender este pedido. Fale com ela pelo WhatsApp.</p>' : `<ol class="passos">${seq.map((s, n) => `<li class="${n <= at ? 'ok' : ''} ${n === at ? 'ag' : ''}">${n === 3 && !p.entrega ? 'Retirado' : PASSOS[s]}</li>`).join('')}</ol>`}
  ${p.tempo && !['fim', 'cancelado'].includes(p.st) ? `<p><b>Tempo estimado: ${tempo(p.tempo)}</b></p>` : ''}<p class="peq">Esta tela muda sozinha quando a pizzaria atualiza o pedido.</p><ul class="linhas">${p.itens.map(l => `<li style="grid-template-columns:1fr auto"><span>${l.q}x ${esc(l.nome)}</span><b>${brl(l.v * l.q)}</b></li>`).join('')}</ul><dl class="tot"><div class="t"><dt>Total</dt><dd>${brl(p.total)}</dd></div></dl>
  <div class="acoes" style="margin-top:22px"><a class="bt zap" target="_blank" rel="noopener" href="${esc(zap(cfg.zap, textoPedido(p)))}">Enviar também pelo WhatsApp</a><button class="bt2" data-fecha>Voltar ao site</button></div>`, true);
}
function meus() {
  tela = 'meus'; const v = pedidos.filter(p => (eu.ids || []).includes(p.id)).reverse();
  abre(`<h2 id="dtit">Meus pedidos</h2>${v.length ? v.map(p => `<div class="ped"><div style="display:flex;justify-content:space-between;gap:10px"><b>Nº ${p.num}, ${new Date(p.quando).toLocaleDateString('pt-BR')}</b><span>${p.st === 'fim' && !p.entrega ? 'Retirado' : PASSOS[p.st]}</span></div><p class="peq">${p.itens.map(l => `${l.q}x ${esc(l.nome)}`).join('; ')}</p><div class="acoes"><button class="bt" data-denovo="${p.id}">Pedir novamente</button><button class="bt2" data-ver="${p.id}">Acompanhar</button></div></div>`).join('') : '<p style="margin:14px 0 22px">Você ainda não fez pedidos neste aparelho. Eles aparecem aqui, prontos para pedir de novo.</p><button class="bt" data-montar>Montar minha pizza</button>'}`, true);
}

/* ---------- tela da pizzaria ---------- */
let aba = 'pedidos', bcard = '', vistos = new Set();
const ABAS = { pedidos: 'Pedidos', cardapio: 'Preços e esgotados', ajustes: 'Dados da pizzaria', copia: 'Backup' };
function painel() {
  const h = pedidos.filter(p => hoje(p) && p.st !== 'cancelado'); $('#presumo').textContent = h.length ? `${h.length} ${h.length === 1 ? 'pedido' : 'pedidos'}, ${brl(h.reduce((s, p) => s + p.total, 0))}` : 'Nenhum pedido ainda. Faça um pelo site do cliente e ele aparece aqui na hora.';
  $('#pab').innerHTML = Object.entries(ABAS).map(([k, n]) => `<button role="tab" data-aba="${k}" aria-selected="${k === aba}">${n}</button>`).join('');
  if (aba === 'pedidos') quadro(); else if (aba === 'cardapio') precos(); else if (aba === 'ajustes') ajustes(); else copia();
}
let mins = ler('mins', {}); // pedidos minimizados neste aparelho; os finalizados já começam minimizados
const ehMin = p => mins[p.id] ?? ['fim', 'cancelado'].includes(p.st);
const noQuadro = () => pedidos.filter(p => hoje(p) || !['fim', 'cancelado'].includes(p.st));
function guardaMins() { mins = Object.fromEntries(Object.entries(mins).filter(([id]) => pedidos.some(p => p.id === id))); gravar('mins', mins); quadro(); }
function comanda(p) {
  const cls = `tk ${p.st === 'novo' && !vistos.has(p.id) ? 'novo' : ''}`;
  if (ehMin(p)) return `<article class="${cls} min"><button class="abre" data-min="${p.id}" aria-expanded="false" title="Abrir pedido"><b>Nº ${p.num}</b><span>${esc(p.nome)}</span><i aria-hidden="true"></i></button></article>`;
  const prox = p.st === 'novo' ? ['preparo', 'Aceitar e preparar'] : p.st === 'preparo' ? [p.entrega ? 'saiu' : 'pronto', p.entrega ? 'Saiu para entrega' : 'Pronto para retirar'] : ['saiu', 'pronto'].includes(p.st) ? ['fim', p.entrega ? 'Marcar entregue' : 'Marcar retirado'] : null;
  return `<article class="${cls}"><button class="abre" data-min="${p.id}" aria-expanded="true" title="Minimizar pedido"><b>Nº ${p.num}</b><span>${esc(p.nome)}</span><i aria-hidden="true"></i></button><div>${new Date(p.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}, ${esc(p.fone)}</div>
  <ul>${p.itens.map(l => `<li><b>${l.q}x</b> ${esc(l.nome)}${extra(l).map(x => `<small>${esc(x)}</small>`).join('')}</li>`).join('')}</ul><div>${p.entrega ? `<b>Entrega:</b> ${esc(p.end)}` : '<b>Retirada no balcão</b>'}</div><div><b>Pagamento:</b> ${esc(p.pag)}${p.troco ? `, troco para ${brl(p.troco)}` : ''}</div>${p.obs ? `<div><b>Obs.:</b> ${esc(p.obs)}</div>` : ''}
  <div class="tt"><span>Total</span><span>${brl(p.total)}</span></div><div class="acoes">${prox ? `<button class="bt" data-st="${p.id},${prox[0]}">${prox[1]}</button>` : ''}<a class="bt zap" target="_blank" rel="noopener" href="${esc(zap(p.fone, textoCliente(p)))}">Avisar no WhatsApp</a>${p.st === 'novo' ? `<button class="bt2" data-st="${p.id},cancelado">Recusar</button>` : ''}</div></article>`;
}
function quadro() {
  const v = noQuadro(), c = [['Novos', ['novo'], 'Pedidos novos tocam e piscam aqui.'], ['No forno', ['preparo'], 'Aceite um pedido para ele vir para cá.'], ['Saiu ou pronto', ['saiu', 'pronto'], 'Pedidos com o entregador ou no balcão.'], ['Finalizados', ['fim', 'cancelado'], 'O que já foi entregue hoje.']];
  const todos = v.length && v.every(ehMin);
  $('#pcorpo').innerHTML = `${v.length ? `<button class="bt2 mtodos" data-mtodos="${todos ? 0 : 1}">${todos ? 'Abrir todos' : 'Minimizar todos'}</button>` : ''}<div class="cols">${c.map(([n, s, t]) => { const x = v.filter(p => s.includes(p.st)); return `<div class="col"><h2><span>${n}</span><span>${x.length}</span></h2>${x.map(comanda).join('') || `<p>${t}</p>`}</div>`; }).join('')}</div>`; v.forEach(p => vistos.add(p.id));
}
function precos() {
  if (!$('#bcard')) $('#pcorpo').innerHTML = `<input id="bcard" type="search" placeholder="Buscar item para mudar o preço" aria-label="Buscar item" style="max-width:420px;margin-bottom:14px"><p class="peq" style="margin-bottom:10px">O que você muda aqui já vale no site do cliente.</p><div class="tab" id="tab"></div>`;
  const q = norm(bcard), v = CARDAPIO.filter(i => !q || norm(CATS[i.c] + ' ' + i.n).includes(q)).slice(0, 60);
  $('#tab').innerHTML = v.map(x => { const i = item(x.id), c = (k, r) => `<input inputmode="decimal" data-pr="${i.id},${k}" value="${Number(i[k]).toFixed(2).replace('.', ',')}" aria-label="Preço ${r} de ${esc(i.n)}">`; return `<div><span>${esc(i.n)}<small>${CATS[i.c]}</small></span>${ehPizza(i) ? c('b', 'broto') + c('g', 'grande') : c('p', '') + '<span></span>'}<label><input type="checkbox" data-off="${i.id}" ${i.off ? 'checked' : ''}>Esgotado</label></div>`; }).join('') + (v.length === 60 ? '<p class="peq" style="padding:14px 0">Mostrando 60 itens. Use a busca para achar os outros.</p>' : '');
}
function ajustes() { if ($('#faj')) return; $('#pcorpo').innerHTML = `<form class="caixa" id="faj"><h2>Dados da pizzaria</h2><div class="logo"><span class="plogo"></span><div class="acoes"><label class="bt2" style="cursor:pointer">Escolher logo<input type="file" accept="image/*" class="esc flogo"></label><button type="button" class="bt2" data-semlogo hidden>Tirar logo</button></div></div><p class="peq">Use o nome e o logo da pizzaria somente com a autorização dela.</p><div class="campos"><label class="m">Nome<input name="nome" maxlength="40" value="${esc(cfg.nome)}"></label><label class="m">WhatsApp que recebe os pedidos<input name="zap" type="tel" placeholder="DDD e número" value="${esc(cfg.zap)}"></label><label class="p">Abre às<input name="abre" type="time" value="${esc(cfg.abre)}"></label><label class="p">Fecha às<input name="fecha" type="time" value="${esc(cfg.fecha)}"></label><label class="p">Taxa de entrega<input name="taxa" inputmode="decimal" value="${Number(cfg.taxa).toFixed(2).replace('.', ',')}"></label><label class="m">Tempo de entrega, em minutos<input name="tent" type="number" min="0" max="300" value="${Number(cfg.tent)}"></label><label class="m">Tempo de retirada, em minutos<input name="tret" type="number" min="0" max="300" value="${Number(cfg.tret)}"></label><label class="m">Cidade<input name="cidade" value="${esc(cfg.cidade)}"></label><label class="m">Preço da meio a meio<select name="meio"><option value="maior" ${cfg.meio === 'maior' ? 'selected' : ''}>Sabor de maior valor</option><option value="media" ${cfg.meio === 'media' ? 'selected' : ''}>Média dos dois sabores</option></select></label></div><p class="peq">Sem número de WhatsApp, o botão do cliente abre a lista de contatos para escolher para quem enviar.</p><div><button class="bt">Salvar dados</button></div></form>`; prevLogo(); }
function prevLogo() { const l = logoOk(cfg.logo); $$('.plogo').forEach(p => p.innerHTML = l ? `<img src="${l}" alt="Logo atual" class="${cfg.logoF === 'r' ? 'red' : ''}">` : 'Sem logo'); $$('[data-semlogo]').forEach(b => b.hidden = !l); }
function editaLogo() {
  if (location.hash === '#painel') { history.replaceState(null, '', '#inicio'); rota(); }
  tela = 'logo'; abre(`<h2 id="dtit">Editar logo e nome</h2><div class="logo" style="margin:20px 0"><span class="plogo"></span><div class="acoes"><label class="bt" style="cursor:pointer">Escolher logo<input type="file" accept="image/*" class="esc flogo"></label><button type="button" class="bt2" data-semlogo hidden>Tirar logo</button></div></div>
  <div class="campos"><label>Nome da pizzaria<input id="enome" maxlength="40" value="${esc(cfg.nome)}"></label></div>
  <fieldset style="margin-top:20px"><legend>Formato da logo</legend><div class="seg"><label><input type="radio" name="lform" value="q" ${cfg.logoF === 'r' ? '' : 'checked'}>Quadrada</label><label><input type="radio" name="lform" value="r" ${cfg.logoF === 'r' ? 'checked' : ''}>Redonda</label></div></fieldset>
  <label for="ltam"><b>Tamanho da logo</b></label><input id="ltam" type="range" min="56" max="180" step="4" value="${Number(cfg.logoT) || 88}">
  <p class="peq">Use o nome e a logo da pizzaria somente com a autorização dela.</p><div class="pe"><button class="bt" data-fecha>Ver como ficou</button></div>`, true); prevLogo();
}
async function trocaLogo(f) { // reduz a imagem para caber no banco e abrir rápido
  const u = URL.createObjectURL(f), i = new Image();
  try { i.src = u; await i.decode(); const k = Math.min(1, 480 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k)); const g = c.getContext('2d'); g.drawImage(i, 0, 0, c.width, c.height); let d = c.toDataURL('image/webp', .85); if (d.length > 190000) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#1a110f'; g.fillRect(0, 0, c.width, c.height); d = c.toDataURL('image/jpeg', .8); } cfg = { ...cfg, logo: d }; guardaLoja(); prevLogo(); avisa('Logo colocado no site'); }
  catch { avisa('Não consegui abrir essa imagem. Tente uma foto JPG ou PNG.'); } finally { URL.revokeObjectURL(u); }
}
function copia() { if ($('#bkp')) return; $('#pcorpo').innerHTML = `<div class="caixa" id="bkp"><h2>Backup</h2><p>Guarde os pedidos, os preços e os dados da pizzaria em um arquivo. Ele abre em qualquer aparelho com este sistema.</p><div class="acoes"><button class="bt" data-exp>Baixar backup</button><label class="bt2" style="cursor:pointer">Abrir backup<input type="file" id="imp" accept=".json,application/json" style="position:absolute;opacity:0;width:1px;height:1px;min-height:0;padding:0"></label></div></div><div class="caixa"><h2>Limpar a demonstração</h2><p>Apaga os pedidos de teste para começar uma apresentação nova. Preços e dados continuam.</p><div><button class="bt2" data-zera>Apagar pedidos de teste</button></div></div>`; }
async function exporta() {
  const t = JSON.stringify({ sistema: 'pizzaria', versao: 1, data: new Date().toISOString(), cfg, over, pedidos }, null, 1), n = `backup-pizzaria-${new Date().toLocaleDateString('sv')}.json`;
  try { const d = window.claude?.use && await window.claude.use('downloads'); if (d) { await d.save({ filename: n, data: t }); return avisa('Backup salvo'); } } catch { return avisa('O backup não foi salvo.'); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'application/json' })); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); avisa('Backup baixado');
}
async function importa(f) {
  try { const d = JSON.parse(await f.text()); if (d.sistema !== 'pizzaria' || !Array.isArray(d.pedidos)) throw 0; cfg = { ...PADRAO, ...d.cfg }; over = d.over || {}; const m = new Map(pedidos.map(p => [p.id, p])); d.pedidos.filter(p => p.id && Array.isArray(p.itens)).forEach(p => { m.set(p.id, p); banco?.doc('pedidos/' + p.id).set(p).catch(() => {}); }); pedidos = [...m.values()].sort((a, b) => a.quando - b.quando); gravar('pedidos', pedidos); guardaLoja(); redesenha(); avisa(`Backup aberto: ${d.pedidos.length} pedidos`); } catch { avisa('Esse arquivo não é um backup deste sistema.'); }
}
let armado = 0;
function zera(b) { if (Date.now() - armado > 5000) { armado = Date.now(); b.textContent = 'Toque de novo para apagar'; return; } armado = 0; pedidos.forEach(p => banco?.doc('pedidos/' + p.id).delete().catch(() => {})); pedidos = []; eu.ids = []; gravar('eu', eu); gravar('pedidos', pedidos); b.textContent = 'Apagar pedidos de teste'; redesenha(); avisa('Pedidos apagados'); }
function exemplo() {
  const l = [{ id: 'p-portuguesa', id2: 'p-calabresa', tam: 'g', q: 1, obs: 'sem cebola' }, { id: 'e-carne', id2: null, tam: null, q: 6, obs: '', ad: ['Limão'] }, { id: 'd-coca-cola-2-l', id2: null, tam: null, q: 1, obs: '' }].filter(x => item(x.id)); l.forEach(x => { x.v = precoDe(x); x.nome = nomeDe(x); });
  const s = soma(l), t = Number(cfg.taxa); guardaPedido({ id: novoId(), num: proxNum(), quando: Date.now(), st: 'novo', nome: 'Cliente de exemplo', fone: '(00) 00000-0000', entrega: true, end: 'Rua de exemplo, 100, Centro', taxa: t, total: s + t, pag: 'Dinheiro', troco: 150, obs: '', itens: l }); toca();
}
function redesenha() {
  const n = novos(); $('#nnovos').hidden = !n; $('#nnovos').textContent = n; if (!$('#painel').hidden && (aba === 'pedidos' || !document.activeElement?.closest('#pcorpo'))) painel();
  if (dlg.open && tela === 'acompanha') { const p = pedidos.find(x => x.id === vendo); if (p) acompanha(vendo); }
}
function rota() { const p = location.hash === '#painel'; $('#painel').hidden = !p; $('#site').hidden = p; $$('.demo a').forEach(a => a.classList.toggle('on', (a.dataset.tela === 'painel') === p)); if (p) { if (dlg.open) fecha(); painel(); scrollTo(0, 0); } }

/* ---------- toques ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button,a'); if (!b) return; const d = b.dataset, tem = k => k in d;
  if (tem('tela')) { e.preventDefault(); history.replaceState(null, '', d.tela === 'painel' ? '#painel' : '#inicio'); return rota(); }
  if (tem('rola')) { e.preventDefault(); return $(b.getAttribute('href')).scrollIntoView(); }
  if (tem('editar')) return editaLogo(); if (tem('fecha')) return fecha(); if (tem('montar')) return montar(); if (tem('sacola')) return verSacola(); if (tem('pedidos')) return meus(); if (tem('fechar')) return fechar();
  if (tem('cat')) { cat = d.cat; filtro = ''; busca = $('#busca').value = ''; quantos = 16; lista(); return $('#cardapio').scrollIntoView(); }
  if (tem('filtro')) { filtro = filtro === d.filtro ? '' : d.filtro; quantos = 16; return lista(); }
  if (b.id === 'mais') { quantos += 24; return lista(); } if (tem('item')) return abreItem(d.item);
  if (tem('alvo')) { mt.alvo = +d.alvo; mt.busca = ''; return refaz(`[data-alvo="${d.alvo}"]`); }
  if (tem('sab')) { if (mt.meio && mt.alvo === 2) mt.id2 = d.sab; else mt.id = d.sab; refaz(); if (innerWidth <= 900) dlg.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (tem('mq')) { mt.q = Math.min(20, Math.max(1, mt.q + +d.mq)); return refaz(`[data-mq="${d.mq}"]`); } if (tem('uq')) { um.q = Math.min(99, Math.max(1, um.q + +d.uq)); um.aberto = !!$('.adic')?.open; const s = dlg.scrollTop; htmlItem(); dlg.scrollTop = s; return; }
  if (tem('poe')) return poe(mt); if (tem('poeum')) return poe(um);
  if (tem('sq')) { const [n, q] = d.sq.split(',').map(Number); sacola[n].q += q; if (sacola[n].q < 1) sacola.splice(n, 1); return verSacola(); }
  if (tem('ver')) return acompanha(d.ver);
  if (tem('denovo')) { const p = pedidos.find(x => x.id === d.denovo); p.itens.forEach(l => { if (item(l.id)) sacola.push({ id: l.id, id2: l.id2 || null, tam: l.tam || null, q: l.q, obs: l.obs || '', ad: l.ad || [] }); }); return verSacola(); }
  if (tem('aba')) { aba = d.aba; $('#pcorpo').innerHTML = ''; return painel(); }
  if (tem('min')) { const p = pedidos.find(x => x.id === d.min); if (!p) return; mins[p.id] = !ehMin(p); guardaMins(); return $(`[data-min="${p.id}"]`)?.focus({ preventScroll: true }); }
  if (tem('mtodos')) { noQuadro().forEach(p => mins[p.id] = d.mtodos === '1'); guardaMins(); return $('[data-mtodos]')?.focus({ preventScroll: true }); }
  if (tem('st')) { const [id, st] = d.st.split(','), p = pedidos.find(x => x.id === id); if (p) guardaPedido({ ...p, st }); return; }
  if (b.id === 'som') { som = !som; if (som) { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); toca(); } b.setAttribute('aria-pressed', som); b.textContent = som ? 'Som ligado' : 'Ligar o som'; return; }
  if (b.id === 'exemplo') return exemplo(); if (tem('semlogo')) { cfg = { ...cfg, logo: '' }; guardaLoja(); prevLogo(); return avisa('Logo retirado'); } if (tem('exp')) return exporta(); if (tem('zera')) return zera(b);
});
document.addEventListener('input', e => {
  const t = e.target; if (t.id === 'busca') { busca = t.value; quantos = 16; filtro = ''; lista(); } else if (t.id === 'msab') { mt.busca = t.value; listaSab(); } else if (t.id === 'mobs') (tela === 'montar' ? mt : um).obs = t.value; else if (t.id === 'bcard') { bcard = t.value; precos(); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.ad) { um.ad = t.checked ? [...um.ad, t.dataset.ad] : um.ad.filter(n => n !== t.dataset.ad); um.aberto = true; const n = t.dataset.ad, s = dlg.scrollTop; htmlItem(); dlg.scrollTop = s; $(`[data-ad="${n}"]`).focus({ preventScroll: true }); }
  else if (t.name === 'lform') { cfg = { ...cfg, logoF: t.value }; guardaLoja(); prevLogo(); } else if (t.id === 'ltam') { cfg = { ...cfg, logoT: +t.value }; guardaLoja(); } else if (t.id === 'enome') { cfg = { ...cfg, nome: t.value.trim() || PADRAO.nome }; guardaLoja(); }
  else if (t.name === 'tam') { mt.tam = t.value; refaz('[name=tam]:checked'); } else if (t.name === 'meio' && t.type === 'radio') { mt.meio = t.value === '1'; mt.alvo = mt.meio ? 2 : 1; refaz('[name=meio]:checked'); } else if (t.form?.id === 'ffecha') totais();
  else if (t.dataset.pr) { const [id, k] = t.dataset.pr.split(','), v = Number(t.value.replace(/\./g, '').replace(',', '.')); if (v > 0) { over[id] = { ...over[id], [k]: v }; guardaLoja(); avisa('Preço atualizado no site'); } else { t.value = Number(item(id)[k]).toFixed(2).replace('.', ','); avisa('Digite um preço, como 45,90.'); } }
  else if (t.dataset.off) { over[t.dataset.off] = { ...over[t.dataset.off], off: t.checked }; guardaLoja(); avisa(t.checked ? 'Marcado como esgotado' : 'Voltou para o cardápio'); } else if (t.classList.contains('flogo') && t.files[0]) { trocaLogo(t.files[0]); t.value = ''; } else if (t.id === 'imp' && t.files[0]) { importa(t.files[0]); t.value = ''; }
});
document.addEventListener('submit', e => { if (e.target.id !== 'faj') return; e.preventDefault(); const f = e.target, tx = Number(f.taxa.value.replace(',', '.')); cfg = { ...cfg, nome: f.nome.value.trim() || PADRAO.nome, zap: f.zap.value.trim(), abre: f.abre.value || PADRAO.abre, fecha: f.fecha.value || PADRAO.fecha, taxa: tx >= 0 ? tx : 0, tent: Math.max(0, +f.tent.value || 0), tret: Math.max(0, +f.tret.value || 0), cidade: f.cidade.value.trim(), meio: f.meio.value }; guardaLoja(); avisa('Dados salvos'); });
addEventListener('hashchange', rota);

const hp = $$('#heropz i'); $('#heropz').classList.add('meia'); hp[0].style.backgroundImage = `url(${img('r-pepe')})`; hp[1].style.backgroundImage = `url(${img('r-champ')})`;
aplicaCfg(); destaques(); lista(); contaSacola(); rota(); redesenha();
