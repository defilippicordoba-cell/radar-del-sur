
import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,signInAnonymously,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore,collection,query,where,onSnapshot} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const app=initializeApp({
    apiKey:'AIzaSyCfmPaQfCfXqP6nUU5zTJAspha63RuzrS4',
    authDomain:'radar-del-sur.firebaseapp.com',
    projectId:'radar-del-sur',
    storageBucket:'radar-del-sur.firebasestorage.app',
    messagingSenderId:'741695050947',
    appId:'1:741695050947:web:7002ed57ab84b66db37e76'
},'radar-public-web');

const auth=getAuth(app);
const db=getFirestore(app);
const $=id=>document.getElementById(id);

let place=null,stop=null,records=[],fresh=false,ready=false,seq=0;

const dateFmt=new Intl.DateTimeFormat('es-AR',{
    dateStyle:'short',
    timeStyle:'short',
    timeZone:'America/Argentina/Buenos_Aires'
});

function renderAlerts(){
    const el=$('alerts');
    el.replaceChildren();

    if(!place){
        el.textContent='Elegí una localidad.';
        return;
    }

    if(!fresh||!navigator.onLine){
        el.textContent='No se pudo confirmar el estado actual de las alertas. Consultá el SMN.';
        return;
    }

    const now=Date.now();

    const active=records.filter(a=>
        a.activo===true &&
        a.tipo==='smn_referencia' &&
        a.inicio?.toMillis()<=now &&
        a.vencimiento?.toMillis()>now
    );

    if(!active.length){
        el.textContent='Sin avisos vigentes publicados en Radar del Sur.';
        return;
    }

    for(const a of active){
        const div=document.createElement('div');
        div.className='alert';

        div.style.borderColor=({
            Amarillo:'#eacb38',
            Naranja:'#f39a44',
            Rojo:'#ef5555'
        })[a.nivel]||'#55c8df';

        div.textContent=`${a.nivel} · ${a.fenomeno}\n${a.mensaje}\nVence: ${dateFmt.format(a.vencimiento.toDate())}`;

        el.append(div);
    }
}

function subscribe(){
    stop?.();
    stop=null;
    fresh=false;
    records=[];
    renderAlerts();

    if(!ready||!place)return;

    stop=onSnapshot(
        query(
            collection(db,'avisos'),
            where('departamentoIds','array-contains',place.dep)
        ),
        {includeMetadataChanges:true},
        s=>{
            records=s.docs.map(d=>d.data());
            fresh=!s.metadata.fromCache;
            renderAlerts();
        },
        ()=>{
            fresh=false;
            renderAlerts();
        }
    );
}

onAuthStateChanged(auth,async u=>{
    if(u){
        ready=true;
        subscribe();
    }else{
        ready=false;
        try{
            await signInAnonymously(auth);
        }catch{
            fresh=false;
            renderAlerts();
        }
    }
});

function weatherInfo(c,isDay=true){
    if(c===0)
        return [isDay?'☀️':'🌙','Despejado'];

    if(c===1)
        return [isDay?'🌤️':'☁️','Mayormente despejado'];

    if(c===2)
        return [isDay?'⛅':'☁️','Parcialmente nublado'];

    if(c===3)
        return ['☁️','Cubierto'];

    if([45,48].includes(c))
        return ['🌫️','Niebla'];

    if([51,53,55].includes(c))
        return ['🌦️','Llovizna'];

    if([56,57].includes(c))
        return ['🌧️','Llovizna helada'];

    if([61,63,65].includes(c))
        return ['🌧️','Lluvia'];

    if([66,67].includes(c))
        return ['🌧️','Lluvia helada'];

    if([71,73,75,77].includes(c))
        return ['❄️','Nieve'];

    if([80,81,82].includes(c))
        return ['🌦️','Chaparrones'];

    if([85,86].includes(c))
        return ['🌨️','Nevadas'];

    if(c===95)
        return ['⛈️','Tormentas'];

    if([96,99].includes(c))
        return ['⛈️','Tormentas con granizo'];

    return ['❔','Estado no disponible'];
}

async function weather(){
    if(!place)return;

    const n=++seq,p=place;

    $('weather').textContent='Actualizando…';
    $('forecast').replaceChildren();

    try{
        const url=new URL(
            'https://api.open-meteo.com/v1/forecast'
        );

        url.search=new URLSearchParams({
            latitude:p.lat,
            longitude:p.lon,
            current:'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,is_day',
            daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
            timezone:'America/Argentina/Buenos_Aires',
            forecast_days:7
        });

        const r=await fetch(url);

        if(!r.ok)throw Error();

        const j=await r.json();

        if(n!==seq)return;

        const c=j.current;
        const info=weatherInfo(
            c.weather_code,c.is_day===1
        );

        const main=document.createElement('div');
        main.style.display='flex';
        main.style.alignItems='center';
        main.style.justifyContent='center';
        main.style.gap='18px';
        main.style.padding='12px 0';

        const icon=document.createElement('span');
        icon.textContent=info[0];
        icon.style.fontSize='64px';
        icon.style.lineHeight='1';

        const temp=document.createElement('div');
        temp.className='temp';
        temp.textContent=`${Math.round(c.temperature_2m)} °C`;

        main.append(icon,temp);

        const desc=document.createElement('div');
        desc.textContent=info[1];
        desc.style.fontSize='20px';
        desc.style.fontWeight='600';
        desc.style.textAlign='center';
        desc.style.marginBottom='12px';

        const details=document.createElement('div');
        details.style.display='flex';
        details.style.justifyContent='space-around';
        details.style.flexWrap='wrap';
        details.style.gap='12px';

        const humidity=document.createElement('span');
        humidity.textContent=`💧 Humedad ${c.relative_humidity_2m}%`;

        const wind=document.createElement('span');
        wind.textContent=`💨 Viento ${c.wind_speed_10m} km/h`;

        details.append(humidity,wind);

        $('weather').replaceChildren(
            main,desc,details
        );

        j.daily.time.forEach((d,i)=>{

            const info=weatherInfo(
                j.daily.weather_code[i]
            );

            const row=document.createElement('div');
            row.className='day';
            row.style.display='flex';
            row.style.alignItems='center';
            row.style.justifyContent='space-between';
            row.style.gap='10px';
            row.style.padding='12px 0';

            const left=document.createElement('div');
            left.style.display='flex';
            left.style.alignItems='center';
            left.style.gap='10px';
            left.style.flex='1';
            left.style.minWidth='0';

            const dayIcon=document.createElement('span');
            dayIcon.textContent=info[0];
            dayIcon.style.fontSize='32px';
            dayIcon.style.flexShrink='0';

            const dayText=document.createElement('div');

            const date=document.createElement('div');
            date.style.fontWeight='600';
            date.textContent=new Date(
                d+'T12:00:00-03:00'
            ).toLocaleDateString('es-AR',{
                weekday:'short',
                day:'numeric',
                month:'numeric',
                timeZone:'America/Argentina/Buenos_Aires'
            });

            const description=document.createElement('div');
            description.textContent=info[1];
            description.style.fontSize='12px';
            description.style.color='#a9bbcc';

            dayText.append(date,description);
            left.append(dayIcon,dayText);

            const right=document.createElement('div');
            right.style.textAlign='right';
            right.style.flexShrink='0';

            const temperatures=document.createElement('div');

            const min=document.createElement('span');
            min.style.color='#55c8df';
            min.textContent=`${Math.round(j.daily.temperature_2m_min[i])}°`;

            const max=document.createElement('span');
            max.style.color='#ffb45b';
            max.textContent=`${Math.round(j.daily.temperature_2m_max[i])}°`;

            temperatures.append(
                min,
                document.createTextNode(' / '),
                max
            );

            const rain=document.createElement('div');
            rain.style.fontSize='12px';
            rain.style.color='#a9bbcc';

            const probability=j.daily.precipitation_probability_max[i];

            rain.textContent=probability==null
                ?'💧 —'
                :`💧 ${probability}%`;

            right.append(temperatures,rain);
            row.append(left,right);

            $('forecast').append(row);
        });

    }catch{
        if(n===seq){
            $('weather').textContent=
                'Pronóstico no disponible. Intentá nuevamente con internet.';
            $('forecast').replaceChildren();
        }
    }
}

function choose(p){
    place=p;

    try{
        localStorage.setItem(
            'radar-localidad',
            JSON.stringify(p)
        );
    }catch{}

    $('selected').textContent=`${p.name}, ${p.prov}`;
    $('results').replaceChildren();

    subscribe();
    weather();
}

$('search').onsubmit=async e=>{
    e.preventDefault();

    $('results').replaceChildren();
    $('searchStatus').textContent='Buscando…';

    try{
        const url=new URL(
            'https://apis.datos.gob.ar/georef/api/localidades'
        );

        url.search=new URLSearchParams({
            nombre:$('town').value.trim(),
            max:20,
            campos:'nombre,provincia,departamento,centroide'
        });

        const r=await fetch(url);

        if(!r.ok)throw Error();

        const j=await r.json();
        let count=0;

        for(const l of j.localidades||[]){

            if(
                !l.departamento?.id ||
                !Number.isFinite(l.centroide?.lat) ||
                !Number.isFinite(l.centroide?.lon)
            )continue;

            const b=document.createElement('button');

            b.textContent=`${l.nombre} — ${l.provincia.nombre} (${l.departamento.nombre})`;

            b.onclick=()=>{
                choose({
                    name:l.nombre,
                    prov:l.provincia.nombre,
                    dep:String(l.departamento.id),
                    lat:l.centroide.lat,
                    lon:l.centroide.lon
                });

                $('searchStatus').textContent='';
            };

            $('results').append(b);
            count++;
        }

        $('searchStatus').textContent=count
            ?'Elegí el resultado correcto.'
            :'No se encontraron localidades.';

    }catch{
        $('searchStatus').textContent=
            'No se pudo consultar GeoRef. Intentá nuevamente.';
    }
};

$('reset').onclick=()=>{
    place=null;
    seq++;

    try{
        localStorage.removeItem('radar-localidad');
    }catch{}

    $('selected').textContent='Seleccioná una localidad';
    $('weather').textContent='Elegí una localidad.';
    $('forecast').replaceChildren();

    subscribe();
};

try{
    const p=JSON.parse(
        localStorage.getItem('radar-localidad')
    );

    if(
        p?.dep &&
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lon)
    )choose(p);

}catch{}

setInterval(renderAlerts,15000);
setInterval(weather,600000);

window.addEventListener('offline',()=>{
    fresh=false;
    renderAlerts();
});

window.addEventListener('online',()=>{
    subscribe();
    weather();
});

document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){
        renderAlerts();
        weather();
    }
});

if('serviceWorker'in navigator){
    navigator.serviceWorker.register('./sw.js')
        .catch(()=>{});
}
