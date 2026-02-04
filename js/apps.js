const PROXY_URL = "https://cem-encuestas.nelson-calidad15.workers.dev";
const API_TOKEN = "autosol12345678";
const ENCUESTA  = "Encuesta CEM";

let QUESTIONS = [];
const ANSWERS = {};
const $ = (id) => document.getElementById(id);
const toast = (m, cls)=> {
  const el = $("toast");
  el.textContent = m || "";
  el.className = "toast";
  if(m && cls) el.classList.add(cls);
};
const esc = (s)=> String(s).replace(/[&<>"']/g, m => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" }[m]));

async function loadQuestions(){
  toast("Cargando preguntas...");
  $("questions").innerHTML = "";
  Object.keys(ANSWERS).forEach(k => delete ANSWERS[k]);

  const url = `${PROXY_URL}?json=1&token=${encodeURIComponent(API_TOKEN)}&encuesta=${encodeURIComponent(ENCUESTA)}`;
  const res = await fetch(url);
  const data = await res.json();

  if(!data.ok){ toast("Error: " + (data.error || "No se pudo cargar"), "err"); return; }
  QUESTIONS = data.preguntas || [];
  renderQuestions();
  toast("");
}

function updateProgress(){
  const total = QUESTIONS.length;
  const count = Object.keys(ANSWERS).length;
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  const el = $("progressPill");
  if(el) el.innerHTML = `Progreso: <strong>${pct}%</strong>`;
}

function renderQuestions(){
  const wrap = $("questions");
  wrap.innerHTML = "";

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if(entry.isIntersecting){
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });

  QUESTIONS.forEach((q, idx) => {
    const div = document.createElement("div");
    div.className = "q";

    // escala 1..5
    const labels = ["Muy bajo","Bajo","Medio","Alto","Excelente"];

    div.innerHTML = `
      <h3>${esc(q.pregunta)}</h3>

      <div class="scale5" role="group" aria-label="Escala 1 a 5">
        ${Array.from({length:5},(_,k)=>{
          const v = k+1;
          return `
            <div class="rateBtn" data-qid="${esc(q.id)}" data-val="${v}">
              <div class="n">${v}</div>
              <span class="lab">${labels[k]}</span>
            </div>
          `;
        }).join("")}
      </div>

      <div class="bar" aria-hidden="true"><div id="bar_${esc(q.id)}"></div></div>
      <div class="hint"><span>1 = Muy bajo</span><span>5 = Excelente</span></div>
    `;

    wrap.appendChild(div);
    observer.observe(div);
  });

  wrap.querySelectorAll(".rateBtn").forEach(btn => {
    btn.addEventListener("click", () => {
      const qid = btn.getAttribute("data-qid");
      const val = Number(btn.getAttribute("data-val"));

      // activar solo uno por pregunta
      const group = btn.parentElement;
      group.classList.add("answered");
      group.querySelectorAll(".rateBtn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");

      ANSWERS[qid] = val;

      // barra visual
      const bar = document.getElementById(`bar_${qid}`);
      if (bar) bar.style.width = `${(val/5)*100}%`;

      updateProgress();
    });
  });

  updateProgress();
}

function validate(){
  // 1. Validar Preguntas (Puntajes)
  for(const q of QUESTIONS){
    if(!(q.id in ANSWERS)) return `Falta responder: "${q.pregunta}"`;
  }

  // 2. Obtener valores
  const nombre = $("nombre").value.trim();
  const telefono = $("telefono").value.trim();
  const vin = $("vin").value.trim();
  const sucursal = $("sucursal").value;
  const asesor = $("asesor").value.trim();
  const comentario = $("comentario").value.trim();

  // Expresiones regulares (RegEx)
  const rgxLetras = /^[a-zA-ZÀ-ÿ\u00f1\u00d1\s]+$/; // Solo letras y espacios (incluye tildes y ñ)
  const rgxNumeros = /^[0-9]+$/;                   // Solo números
  const rgxAlfa = /^[a-zA-Z0-9]+$/;                // Letras y números (sin espacios para VIN)

  // 3. Validar Campos Obligatorios y Formatos
  if(!nombre) return "El campo 'Nombre' es obligatorio.";
  if(!rgxLetras.test(nombre)) return "El 'Nombre' solo debe contener letras.";

  if(!telefono) return "El campo 'Teléfono' es obligatorio.";
  if(!rgxNumeros.test(telefono)) return "El 'Teléfono' solo debe contener números.";

  if(!vin) return "El campo 'Chasis o VIN' es obligatorio.";
  if(!rgxAlfa.test(vin)) return "El 'Chasis' solo debe contener letras y números.";

  if(!sucursal) return "Debes seleccionar una 'Sucursal'.";

  if(!asesor) return "El campo 'Asesor' es obligatorio.";
  if(!rgxLetras.test(asesor)) return "El 'Asesor' solo debe contener letras.";

  // Comentario es opcional, pero si se llena, validamos longitud (aunque el HTML ya lo limita)
  if(comentario.length > 500) return "El comentario no puede superar los 500 caracteres.";

  return null;
}

async function send(){
  const err = validate();
  if(err){ toast(err, "err"); return; }

  $("btnSend").disabled = true;
  toast("Enviando...");

  const payload = {
    token: API_TOKEN,
    encuesta: ENCUESTA,
    meta: {
      nombre: $("nombre").value.trim(),
      telefono: $("telefono").value.trim(),
      vin: $("vin").value.trim(),
      asesor: $("asesor").value.trim(),
      sucursal: $("sucursal").value,
      comentario: $("comentario").value.trim()
    },
    respuestas: QUESTIONS.map(q=>({
      id_pregunta: q.id,
      pregunta: q.pregunta,
      respuesta: ANSWERS[q.id]
    })),
    user_agent: navigator.userAgent
  };

  try{
    const res = await fetch(PROXY_URL, {
      method:"POST",
      headers:{ "Content-Type":"application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if(!data.ok){ toast("Error: " + (data.error || "No se pudo guardar"), "err"); return; }
    
    toast("¡Gracias! Encuesta registrada.", "ok");

    // Redireccionar a la página de gracias tras 5 segundos
    setTimeout(() => {
      const nombre = $("nombre").value.trim();
      window.location.href = `gracias.html?nombre=${encodeURIComponent(nombre)}`;
    }, 5000);
  } catch(e){
    toast("Error de red: " + e, "err");
  } finally {
    $("btnSend").disabled = false;
  }
}

const FAQ = [
  { q:"¿Para qué es esta encuesta?", a:"Es una encuesta CEM para mejorar la experiencia de compra en Autosol." },
  { q:"¿Cuánto tarda?", a:"Menos de 1 minuto. Escala 0 a 5." },
  { q:"¿Mis datos son obligatorios?", a:"No, son opcionales." }
];
function addBubble(t, me){
  const d=document.createElement("div");
  d.className="bubble"+(me?" me":"");
  d.textContent=t;
  $("chatBody").appendChild(d);
  $("chatBody").scrollTop=$("chatBody").scrollHeight;
}
function initChat(){
  const quick=$("quick");
  FAQ.forEach(item=>{
    const b=document.createElement("button");
    b.className="chip"; b.type="button"; b.textContent=item.q;
    b.onclick=()=>{ addBubble(item.q,true); addBubble(item.a,false); };
    quick.appendChild(b);
  });
  $("chatFab").onclick = () => {
    const w = $("chatWin");
    if (w.style.display === "block") closeChat();
    else openChat();
  };

  $("chatClose").onclick = closeChat;
}

$("btnSend").onclick = send;
$("btnReload").onclick = loadQuestions;
initChat();
loadQuestions();

window.addEventListener("pageshow", (event) => {
  // Limpiar campos de texto para asegurar un formulario fresco
  $("nombre").value = "";
  $("telefono").value = "";
  $("vin").value = "";
  $("sucursal").selectedIndex = 0;
  $("asesor").value = "";
  $("comentario").value = "";
  
  // Recargar preguntas SOLO si la página viene de la memoria caché (botón Atrás)
  if (event.persisted) {
    loadQuestions();
  }
});
function openChat(){
  const w = document.getElementById("chatWin");
  w.style.display = "block";
  requestAnimationFrame(() => {
    w.classList.add("show");
  });
}

function closeChat(){
  const w = document.getElementById("chatWin");
  w.classList.remove("show");
  setTimeout(() => {
    w.style.display = "none";
  }, 180);
}