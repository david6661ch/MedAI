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
        // Compactar una vez al desplazarse. Cambiar el tamaño del aviso modifica
        // el scroll disponible; no volver a expandirlo automáticamente por ese cambio.
        let compact=false,userChoice=false;
        function setCompact(value){
            if(value===compact&&toggle.hasAttribute('aria-expanded'))return;
            compact=value;
            notice.classList.toggle('notice-compact',compact);
            description.hidden=compact;brief.hidden=!compact;toggle.hidden=false;
            toggle.textContent=compact?'Ver aviso completo':'Reducir aviso';
            toggle.setAttribute('aria-expanded',String(!compact));
        }
        setCompact(window.innerHeight<480);
        toggle.addEventListener('click',()=>{userChoice=true;setCompact(!compact);});
        content.addEventListener('scroll',()=>{
            if(!userChoice&&!compact&&content.scrollTop>32)setCompact(true);
        },{passive:true});
        const sidebar=shell.querySelector('.sidebar'),brand=sidebar?.querySelector('.brand');
        if(brand){
            const navButton=document.createElement('button');navButton.type='button';navButton.className='mobile-nav-toggle';
            navButton.textContent='Menú';navButton.setAttribute('aria-expanded','false');brand.append(navButton);
            navButton.addEventListener('click',()=>{const open=shell.classList.toggle('mobile-nav-open');navButton.setAttribute('aria-expanded',String(open));});
        }
        // CSS dvh gestiona el viewport habitual. Solo actualizar una altura JS
        // cuando un teclado táctil reduce visualViewport; nunca durante scroll.
        let frame=0,lastHeight='';
        function schedule(){
            if(frame)return;
            frame=requestAnimationFrame(()=>{
                frame=0;
                const vv=window.visualViewport;
                const editing=document.activeElement===input;
                const keyboard=editing&&window.matchMedia('(pointer: coarse)').matches&&vv&&vv.scale===1&&window.innerHeight-vv.height>80;
                const height=keyboard?Math.floor(vv.height)+'px':'';
                if(height!==lastHeight){
                    lastHeight=height;
                    if(height)shell.style.setProperty('--chat-viewport',height);else shell.style.removeProperty('--chat-viewport');
                }
                if(!userChoice&&!compact&&(keyboard||window.innerHeight<480))setCompact(true);
            });
        }
        window.addEventListener('resize',schedule);window.addEventListener('pageshow',schedule);
        window.visualViewport?.addEventListener('resize',schedule);
        input.addEventListener('focus',schedule);input.addEventListener('blur',schedule);
        schedule();
    }
}
