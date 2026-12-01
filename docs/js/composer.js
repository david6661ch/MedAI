// Ajuste automático para navegadores sin soporte nativo de field-sizing.
const input = document.getElementById('consulta');

if (input && !window.CSS?.supports?.('field-sizing', 'content')) {
    function resizeInput() {
        // Restablecer primero permite que el campo se reduzca al borrar texto.
        input.style.height = 'auto';
        input.style.height = input.scrollHeight + 'px';
        // CSS limita la altura; el texto adicional se desplaza dentro del campo.
    }

    input.addEventListener('input', resizeInput);
    window.addEventListener('resize', resizeInput);
    window.addEventListener('pageshow', resizeInput);
    resizeInput();
}

// La conversación tiene su propio desplazamiento y el compositor no sale del viewport.
if(input){
    const main=input.closest('.main-panel'),shell=main?.closest('.app-shell');
    const content=main?.querySelector('.main-content'),composer=input.closest('.composer-area');
    const notice=composer?.querySelector('.medical-notice'),description=notice?.querySelector('.medical-notice-description');
    if(shell&&content&&notice&&description){
        shell.classList.add('chat-shell');main.classList.add('chat-panel');
        content.tabIndex=0;content.setAttribute('aria-label','Contenido y conversación');
        const toggle=document.createElement('button');toggle.type='button';toggle.className='notice-toggle';
        const brief=document.createElement('span');brief.className='notice-brief';brief.textContent='No sustituye la atención médica.';
        description.id='aviso-medico-detalle';toggle.setAttribute('aria-controls',description.id);
        notice.querySelector('span')?.append(brief,toggle);
        let expanded=false,compact=false;
        function renderNotice(){
            const small=(content.scrollTop>72||window.scrollY>72||(window.visualViewport?.height||window.innerHeight)<480);
            if(!small)expanded=false;
            compact=small&&!expanded;
            notice.classList.toggle('notice-compact',compact);
            description.hidden=compact;brief.hidden=!compact;toggle.hidden=!small;
            toggle.textContent=compact?'Ver aviso completo':'Reducir aviso';
            toggle.setAttribute('aria-expanded',String(!compact));
        }
        toggle.addEventListener('click',()=>{expanded=compact;renderNotice();});
        const sidebar=shell.querySelector('.sidebar'),brand=sidebar?.querySelector('.brand');
        if(brand){
            const navButton=document.createElement('button');navButton.type='button';navButton.className='mobile-nav-toggle';
            navButton.textContent='Menú';navButton.setAttribute('aria-expanded','false');brand.append(navButton);
            navButton.addEventListener('click',()=>{const open=shell.classList.toggle('mobile-nav-open');navButton.setAttribute('aria-expanded',String(open));});
        }
        let frame=0;
        function schedule(){
            if(frame)return;
            frame=requestAnimationFrame(()=>{frame=0;const height=window.visualViewport?.height||window.innerHeight;shell.style.setProperty('--chat-viewport',Math.round(height)+'px');renderNotice();});
        }
        content.addEventListener('scroll',schedule,{passive:true});window.addEventListener('scroll',schedule,{passive:true});
        window.addEventListener('resize',schedule);window.addEventListener('pageshow',schedule);
        window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule);
        schedule();
    }
}
