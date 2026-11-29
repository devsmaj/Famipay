(() => {
    const slides = [
        ['Built for your everyday life.','Discover everyday financial services.','#003c30','wallet','Emerald leather FAMIPAY wallet'],
        ['Your money. Your freedom.','Manage your FCFA wallet.','#075b45','money','Central African CFA franc banknotes and coins'],
        ['One wallet. More possibilities.','Explore digital payments and upcoming virtual cards.','#102d3b','card','FAMIPAY virtual card floating above a wallet'],
        ['Discover more with FAMIPAY.','Create your account and get started.','#086e62','phone','Smartphone displaying FAMIPAY with a verification checkmark']
    ];
    let i=0, paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el=id=>document.getElementById(id);
    const image=document.createElement('img');image.width=720;image.height=720;image.decoding='async';image.fetchPriority='high';
    el('art').append(image);
    function paint(){
        const [title,desc,bg,asset,alt]=slides[i];
        document.body.style.background=bg;
        el('title').textContent=title;el('desc').textContent=desc;
        image.src='assets/illustrations/onboarding/'+asset+'.webp';image.alt=alt;
        el('art').dataset.paused=String(paused);
        [...el('bars').children].forEach((button,n)=>{
            button.classList.toggle('active',n===i);button.setAttribute('aria-current',n===i?'true':'false');
        });
        el('pause').textContent=paused?'Play':'Pause';
        window.i18n?.updatePageTranslations();
    }
    slides.forEach((slide,n)=>{
        const button=document.createElement('button');button.type='button';
        button.setAttribute('aria-label','Welcome screen '+(n+1));
        button.onclick=()=>{i=n;paint();};el('bars').append(button);
        const preload=new Image();preload.src='assets/illustrations/onboarding/'+slide[3]+'.webp';
    });
    el('pause').onclick=()=>{paused=!paused;paint();};
    setInterval(()=>{if(!paused&&!document.hidden){i=(i+1)%slides.length;paint();}},6500);
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',event=>{
        if(event.matches){paused=true;paint();}
    });
    paint();
})();
