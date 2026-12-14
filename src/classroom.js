import { h, isQ } from './util/dom.js';
import { t, pick, recordName } from './core/i18n.js';
import { entry } from './data/atlas.js';
import { findRecords } from './ui/place-picker.js';
import { formatDate } from './text/dates.js';
import { work, setup, tr, button, atlas, retry, copy, link } from './workspace.js';

async function start() {
  await setup('classroom');
  const route = h('ol', { testid:'stops' });
  const result = h('div', { 'aria-live':'polite' });
  const input = h('input', { type:'search', maxlength:80, placeholder:tr('Por ejemplo, Napoleón','For example, Napoleon'), testid:'lookup' });
  const share = copy();
  const ids = [...new Set(location.hash.slice(1).split(',').filter(q => isQ(q) && q.length <= 12))].slice(0,12);
  let generation = 0;
  let search = 0;
  async function render() {
    const token = ++generation;
    history.replaceState(null,'',location.pathname+location.search+(ids.length ? '#'+ids.join(',') : ''));
    share.disabled = !ids.length;
    const records = await Promise.all(ids.map(entry));
    if (token !== generation) return;
    route.replaceChildren(...ids.map((id,i) => {
      const r = records[i];
      const label = r && [pick(r.name),formatDate(r.start)].filter(Boolean).join(' · ');
      const up = () => { [ids[i-1],ids[i]] = [ids[i],ids[i-1]]; render(); };
      return h('li',null,r ? atlas({id},label) : t('common.noRecords'),
        h('div', { class:'tools' }, button(tr('Subir','Move up'),up,{disabled:i===0}),
          button(tr('Quitar','Remove'),()=>{ids.splice(i,1);render();})));
    }));
  }
  async function find() {
    const token = ++search;
    result.textContent = t('common.loading');
    try {
      const rows = await findRecords('search',input.value,6);
      if (token !== search) return;
      result.replaceChildren(...rows.filter(r=>isQ(r.q)).map(row=>h('p',null,button(
        '+ '+recordName(row)+' '+formatDate(row),()=>{
          if (ids.length >= 12 || ids.includes(row.q)) return;
          ids.push(row.q);
          input.value = '';
          result.replaceChildren();
          render();
          input.focus();
        },{disabled:ids.includes(row.q)||ids.length>=12}))));
      if (!result.childElementCount) result.textContent=t('common.noRecords');
    } catch { if (token===search) result.replaceChildren(button(t('data.retry'),find)); }
  }
  input.addEventListener('keydown',e=>{ if(e.key==='Enter') find(); });
  input.addEventListener('input',()=>{search++; result.replaceChildren();});
  const editor = h('section',{class:'card'},h('h2',null,tr('Prepara una ruta','Plan a route')),
    h('p',null,tr('Añade hasta 12 fichas, ordénalas y comparte el enlace con tu clase. El enlace solo contiene los identificadores de las fichas.',
      'Add up to 12 records, put them in order and share the link with your class. The route stores only record IDs in the link.')),
    h('label',{class:'field'},t('search.label'),input),button(tr('Buscar','Search'),find),result,route,
    h('div',{class:'tools'},share,button(tr('Cargar ejemplo','Load example'),()=>{
      ids.splice(0,ids.length,'Q361','Q132568','Q253224','Q8736'); render();
    },{testid:'sample'})));
  const quiz = h('section',{class:'card'});
  work.append(h('div',{class:'tools'},atlas({page:'teachers'},t('menu.teachers')),
    link('/compare/?mode=places&lang='+document.documentElement.lang,'Barcelona / Tenochtitlan · 1492')),
    h('div',{class:'grid'},editor,quiz));
  await render();
  const questions = [
    [tr('¿Dónde estaba Tenochtitlan?', 'Where was Tenochtitlan?'), [tr('Perú','Peru'),tr('México','Mexico'),'Cuba'],1,'Q13695'],
    [tr('¿Qué dos batallas ocurrieron en el mismo año?', 'Which two battles took place in the same year?'),
      ['Trafalgar / Waterloo',tr('Waterloo / Borodinó','Waterloo / Borodino'),'Trafalgar / Austerlitz'],2,'Q134114'],
    [tr('Elige el orden de más antiguo a más reciente.', 'Choose the order from earliest to latest.'),
      ['Accio, Granada, Waterloo','Waterloo, Accio, Granada','Granada, Waterloo, Accio'].map(s=>s.replace('Accio',tr('Accio','Actium'))),0,'Q160387']
  ];
  let score = 0;
  function show(i) {
    if (i===questions.length) {
      quiz.replaceChildren(h('h2',null,tr('Resultado','Score')+' · '+score+' / '+i),
        button(tr('Repetir','Try again'),()=>{score=0;show(0);}));
      return;
    }
    const [title,choices,correct,q] = questions[i];
    const feedback = h('div',{role:'status'});
    const answers = choices.map((answer,j)=>button(answer,()=>{
      answers.forEach(b=>{b.disabled=true;});
      if(j===correct) score++;
      feedback.replaceChildren(h('p',null,j===correct ? tr('Correcto.','Correct.') : tr('Respuesta correcta. ','Correct answer. ')+choices[correct]),
        h('p',null,atlas({id:q},tr('Ver la ficha','Open record'))),
        button(t('story.next'),()=>show(i+1),{class:'primary',testid:'next'}));
    },{testid:'answer-'+j}));
    quiz.replaceChildren(h('p',{class:'eyebrow'},tr('Reto','Challenge')+' '+(i+1)+' / '+questions.length),
      h('h2',null,title),...answers.map(b=>h('p',null,b)),feedback);
  }
  show(0);
}
start().catch(retry);
