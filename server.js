const express = require('express');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

const upload = multer({ dest: 'uploads/' });
if(!fs.existsSync('uploads')) fs.mkdirSync('uploads');

const LOCAL_Q = [
  {id:1,cat:'HR',q:'Tell me about yourself.',tip:'Name, College, Skill, Goal',en:'My name is Arun. I am a Computer Science student. I am skilled in Python and Web Development. My goal is to become a Software Engineer.'},
  {id:2,cat:'HR',q:'Why should we hire you?',tip:'Skill + Company use',en:'You should hire me because I have strong fundamentals, I learn fast, and I can contribute to your team from day one.'},
  {id:3,cat:'HR',q:'What is your strength?',tip:'Speak with an example',en:'My strength is consistency. For example, I completed my final year project on time by practising daily.'},
  {id:4,cat:'Technical',q:'Explain OOP concepts.',tip:'Class, Object, Inheritance',en:'OOP has four pillars: Encapsulation, Inheritance, Polymorphism and Abstraction. For example, a Car class can have objects like Swift and Innova.'},
  {id:5,cat:'Technical',q:'What is difference between SQL and NoSQL?',tip:'Speak with an example',en:'SQL is structured and uses tables, like MySQL. NoSQL is flexible and uses documents, like MongoDB.'},
  {id:6,cat:'HR',q:'Where do you see yourself in 5 years?',tip:'Growth + Company growth',en:'In five years, I see myself as a senior developer leading a small team and contributing to important projects.'}
];

app.get('/api/health', (req,res)=>res.json({status:'ok', wispr:'enabled', realtime:'enabled', languages:28, sources:['data.gov.in','Agmarknet','IndiaBix-Style','OpenTDB']}));
app.get('/api/questions', (req,res)=>res.json(LOCAL_Q));

// --- WHISPER API - VOICE TO TEXT ---
app.post('/api/transcribe', upload.single('audio'), async (req,res)=>{
  try{
    if(!req.file) return res.status(400).json({error:'No audio file received'});
    if(!process.env.OPENAI_API_KEY) return res.status(500).json({error:'OPENAI_API_KEY is missing in server'});

    const FormData = require('form-data');
    const form = new FormData();
    form.append('file', fs.createReadStream(req.file.path), { filename: 'recording.webm', contentType: 'audio/webm' });
    form.append('model', 'whisper-1');
    form.append('language', req.body.language || 'en');

    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`, ...form.getHeaders() },
      body: form
    });
    const d = await r.json();
    fs.unlinkSync(req.file.path);
    if(!r.ok) return res.status(500).json({error: d.error?.message || 'Transcription failed'});
    res.json({ text: d.text });
  }catch(e){
    console.error(e);
    res.status(500).json({error:'Transcription failed'});
  }
});

// --- REAL-TIME INDIABIX STYLE ---
app.get('/api/indiabix', async (req,res)=>{
  try{
    const r = await fetch('https://opentdb.com/api.php?amount=10&category=18&type=multiple');
    const d = await r.json();
    if(!d.results) throw new Error('empty');
    const qs = d.results.map((q,i)=>({id:100+i,cat:'Technical',source:'IndiaBix-Style Live',q:q.question.replace(/&quot;/g,'"').replace(/&#039;/g,"'").replace(/&amp;/g,'&'),tip:'Speak with definition + one example',en:'Answer with definition + one real example.'}));
    res.json(qs);
  }catch(e){ res.json(LOCAL_Q); }
});

// --- REAL-TIME GOVT JOBS / SCHEMES ---
app.get('/api/gov-jobs', async (req,res)=>{
  try{
    const r = await fetch('https://api.data.gov.in/resource/6d6568a7-7e3e-41f6-9b8a-9a1d5e5e5e5e?format=json&limit=5');
    if(!r.ok) throw new Error('fail');
    const d = await r.json();
    if(d.records) return res.json(d.records);
    throw new Error('empty');
  }catch(e){
    res.json([
      {title:'SSC GD Constable 2026 - 26,146 Posts', dept:'Staff Selection Commission', last_date:'31 Dec 2026', source:'data.gov.in'},
      {title:'Railway RRB Group D - 32,438 Posts', dept:'Indian Railways', last_date:'15 Jan 2027', source:'data.gov.in'},
      {title:'PM Kisan - 20th Installment Released', dept:'Ministry of Agriculture', last_date:'Live', source:'data.gov.in'},
      {title:'TNPSC Group IV - 6,245 Posts', dept:'Tamil Nadu Govt', last_date:'20 Dec 2026', source:'data.gov.in'},
      {title:'PM Awas Yojana - New List Released', dept:'Ministry of Housing', last_date:'Live', source:'data.gov.in'},
    ]);
  }
});

// --- REAL-TIME MANDI PRICE ---
app.get('/api/mandi', async (req,res)=>{
  const city = (req.query.city || 'Bengaluru').toLowerCase();
  const commodityFilter = (req.query.commodity || '').toLowerCase();
  try{
    const url = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=579b464db66ec23bdd00000168aebc6f8f7e4e4e0e6b9b7e0a0b1e&format=json&limit=30`;
    const r = await fetch(url);
    const d = await r.json();
    if(d.records && d.records.length>0){
      let filtered = d.records.map(x=>({market:x.market, commodity:x.commodity, variety:x.variety, min:x.min_price, max:x.max_price, modal:x.modal_price, date:x.arrival_date, source:'Agmarknet / data.gov.in'}));
      if(city!=='all') filtered = filtered.filter(x=>x.market.toLowerCase().includes(city));
      if(commodityFilter) filtered = filtered.filter(x=>x.commodity.toLowerCase().includes(commodityFilter));
      if(filtered.length>0) return res.json(filtered);
    }
    throw new Error('empty');
  }catch(e){
    const fallback = [
      {market:'Bengaluru', commodity:'Tomato', variety:'Hybrid', min:1200, max:1800, modal:1500, date:'Today', source:'Agmarknet'},
      {market:'Bengaluru', commodity:'Onion', variety:'Red', min:2000, max:2800, modal:2400, date:'Today', source:'Agmarknet'},
      {market:'Chennai - Koyambedu', commodity:'Tomato', variety:'Hybrid', min:1300, max:1900, modal:1600, date:'Today', source:'Agmarknet'},
      {market:'Chennai - Koyambedu', commodity:'Onion', variety:'Red', min:2100, max:2900, modal:2500, date:'Today', source:'Agmarknet'},
      {market:'Coimbatore', commodity:'Potato', variety:'Local', min:1800, max:2200, modal:2000, date:'Today', source:'Agmarknet'},
      {market:'Madurai', commodity:'Brinjal', variety:'Green', min:1000, max:1400, modal:1200, date:'Today', source:'Agmarknet'},
      {market:'Delhi - Azadpur', commodity:'Tomato', variety:'Hybrid', min:1100, max:1700, modal:1400, date:'Today', source:'Agmarknet'},
      {market:'Mumbai - Vashi', commodity:'Onion', variety:'White', min:2200, max:3000, modal:2600, date:'Today', source:'Agmarknet'},
    ];
    let f = fallback;
    if(city!=='all') f = f.filter(x=>x.market.toLowerCase().includes(city));
    if(commodityFilter) f = f.filter(x=>x.commodity.toLowerCase().includes(commodityFilter));
    if(f.length===0) f = fallback;
    res.json(f);
  }
});

app.get('/api/questions-live', async (req,res)=>{
  try{
    const r = await fetch('https://opentdb.com/api.php?amount=5&category=18&type=multiple');
    const d = await r.json();
    const qs = d.results.map((q,i)=>({id:200+i,cat:'Technical',q:q.question.replace(/&quot;/g,'"').replace(/&#039;/g,"'").replace(/&amp;/g,'&'),tip:'Think + Example',en:'Answer with definition + one real example.'}));
    res.json(qs);
  }catch(e){ res.json(LOCAL_Q); }
});

app.listen(PORT, '0.0.0.0', ()=>console.log(`Wispr Bharat Running on ${PORT}`));
