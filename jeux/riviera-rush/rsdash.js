'use strict'
// 911 cockpit. Fixed instruments stay visible through the rotating steering rim.
;(()=>{
 const group=document.createElement('div')
 group.id='rsDash'
 const gradient=(id,colors,h=false)=>'<linearGradient id="'+id+'" x2="'+(h?1:0)+'" y2="'+(h?0:1)+'">'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('')+'</linearGradient>'
 const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
 const defs=gradient('rsHide',['#575860','#272830','#101115','#1b1b20','#060607'])+
 gradient('rsSatin',['#080a0c','#29282f','#565964','#1d1b20','#060607'],true)+
 gradient('rsTrim',['#33333a','#e8e4d8','#7d8184','#25262f','#929292','#f5eee0','#45454a'],true)+
 gradient('rsWhite',['#fcfcff','#d7dde4','#939aa7','#535666'])+
 gradient('rsGold',['#ffe3a2','#f4bd4a','#915611','#60411c'])+
 '<pattern id="rsWeave" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(36)"><rect width="7" height="7" fill="#121217"/><path fill="#28282c" d="M0 0H3V6H0ZM4 3H7V7H4Z"/></pattern>'
 const dials=repeat(5,i=>{
  const main=i===2,x=[374,479,610,741,846][i],r=main?97:i===1||i===3?65:46
  return '<g transform="translate('+x+' 552) scale('+(r/97)+')"><circle r="97" stroke="url(#rsTrim)" stroke-width="4" fill="#07090e"/><circle r="88" stroke="#424547" stroke-width="1" fill="#15171d"/>'+
  repeat(51,j=>'<path transform="rotate('+(-138+j*5.52)+')" stroke="'+(j>42?'#f4362c':j%5?'#b8b8b5':'#fff')+'" stroke-width="'+(j%5?1.2:3)+'" d="M0 -88v'+(j%5?6:11)+'"/>')+
  repeat(11,j=>'<text transform="rotate('+(-138+j*27.6)+') translate(0 -66) rotate('+(138-j*27.6)+')" text-anchor="middle" fill="#f3eadc" font-size="12">'+j+'</text>')+
  (main?'<path id="rsNeedle" d="M-3 -47L0 -92 3 -47Z" fill="#ffc541"/><text y="-36" fill="#ffca55" text-anchor="middle" font-size="12" font-style="italic">GT3 RS</text>':'<path d="M0 4L-3 -1 0 -78 3 -1Z" fill="#ff6731" transform="rotate('+[-64,-26,0,45,56][i]+')"/><circle r="11" fill="url(#rsTrim)"/>')+'</g>'
 })
 group.innerHTML=`<svg viewBox="0 0 1440 810" preserveAspectRatio="none"><defs>${defs}</defs>
 <path fill="url(#rsHide)" d="M0 0H1440V87Q931 116 358 98L0 155Z"/>
 <path fill="#0b0b0e" stroke="#38363a" stroke-width="4" d="M181 22L713 28 790 80 726 94 231 106Z M1104 33L1440 28V88H1068Z"/>
 <path fill="url(#rsWeave)" d="M814 18L1011 15 1056 76 1017 97H865Z"/>
 <path fill="#101114" d="M966 95H991V168H966Z"/>
 <rect x="849" y="126" width="263" height="74" rx="26" fill="#0a0a0d" stroke="#535257" stroke-width="3"/>
 <path fill="url(#rsSatin)" stroke="#0a0a0f" stroke-width="10" d="M-14 3L205 0Q365 96 451 450L330 478Q247 164 0 42ZM1440 80L1332 417 1440 456Z"/>
 <path fill="none" stroke="#eac278" stroke-width="2" stroke-dasharray="4 5" d="M115 6Q347 175 393 429"/>
 <path fill="#161519" d="M218 304L352 410 320 429 208 325Z"/>
 <path fill="url(#rsWhite)" stroke="#101016" stroke-width="6" d="M78 306Q105 241 220 270Q250 283 242 340Q93 381 78 306Z"/>
 <path fill="url(#rsWhite)" d="M376 410Q437 311 602 403L599 421ZM1101 395Q1285 293 1374 400Z"/>
 <path stroke="#18181c" stroke-width="7" d="M923 380L1240 371 1312 378" fill="none"/>
 <path fill="url(#rsHide)" stroke="#111116" stroke-width="5" d="M0 455L324 380 436 410 1190 383 1440 394V810H0Z"/>
 <path fill="url(#rsWeave)" d="M0 481L292 401 380 451 290 497 0 576ZM847 449H1440V577H847Z"/>
 <path fill="#090a0d" stroke="#55545a" stroke-width="4" d="M0 604L249 535 339 613 218 810H0ZM1109 609H1440V774H1143Z"/>
 <path fill="url(#rsTrim)" d="M23 633L228 553 184 649 132 671 163 607Z"/>
 <path fill="url(#rsGold)" d="M194 589L227 575 210 727 187 745Z"/>
 <path fill="none" stroke="#e7bc65" stroke-width="2" stroke-dasharray="5 4" d="M0 470L299 395 394 449M818 430L1440 423M1129 587H1440"/>
 <path fill="url(#rsHide)" stroke="#050708" stroke-width="6" d="M252 625Q275 408 415 398L753 390Q854 390 912 596Z"/>
 <rect x="304" y="452" width="600" height="186" rx="87" fill="#08090c"/>
 ${dials}
 <circle cx="993" cy="381" r="44" fill="#101216" stroke="url(#rsTrim)" stroke-width="4"/>
 <circle cx="993" cy="381" r="35" stroke="#d3d4d7" stroke-width="5" stroke-dasharray="1 8.16"/>
 <path d="M993 382L978 370M993 382L1011 359" stroke="#f6c465" stroke-width="3"/>
 <rect x="901" y="446" width="268" height="166" fill="#06060b" stroke="#54545a" stroke-width="3" rx="9"/>
 <text x="1299" y="514" font-size="32" fill="#efe9e1" text-anchor="middle" font-style="italic" letter-spacing="2">911 GT3 RS</text>
 <path fill="url(#rsSatin)" stroke="#090a0e" stroke-width="6" d="M883 619H1168L1103 810H929Z"/>
 ${repeat(6,i=>'<rect x="908" y="'+(630+i*7)+'" width="230" height="4" fill="#090a0d" stroke="#6b6b68" stroke-width=".6"/>')}
 ${repeat(6,i=>'<rect x="'+(932+i*30)+'" y="687" width="23" height="28" fill="url(#rsTrim)" rx="4"/>')}
 <rect x="985" y="730" width="68" height="121" fill="#09090b" stroke="url(#rsTrim)" stroke-width="7" rx="26"/>
 <path fill="url(#rsHide)" stroke="#d8ac42" stroke-width="2" d="M993 744H1043L1037 795H999Z"/>
 </svg>`
 $('dashLayer').insertBefore(group,$('mirror'))
 const wheel=document.createElement('div')
 wheel.id='rsWheel'
 wheel.innerHTML=`<svg viewBox="0 0 500 500" preserveAspectRatio="none">
 <defs>
 <radialGradient id="rsGrip" r="51%"><stop offset=".73" stop-color="#020203"/><stop offset=".8" stop-color="#343337"/><stop offset=".89" stop-color="#19191f"/><stop offset=".95" stop-color="#393840"/><stop offset="1" stop-color="#09090b"/></radialGradient>
 </defs>
 <path d="M48 204L250 249 452 204V279L332 306 288 454H212L168 306 48 279Z" fill="url(#rsTrim)" stroke="#0b0b0f" stroke-width="6"/>
 <path d="M54 211L179 235 151 291 56 270ZM446 211L321 235 349 291 444 270ZM208 315H292L268 437H232Z" fill="url(#rsWeave)"/>
 <circle cx="250" cy="250" r="216" stroke="#060607" stroke-width="58"/>
 <circle cx="250" cy="250" r="216" stroke="url(#rsGrip)" stroke-width="52"/>
 <circle cx="250" cy="250" r="198" stroke="#edba54" stroke-width="2" stroke-dasharray="5 4"/>
 <path fill="#ffbf3e" d="M243 7H257V60H243Z"/>
 <circle cx="250" cy="264" r="96" fill="url(#rsSatin)" stroke="#060508" stroke-width="4"/>
 <circle cx="250" cy="264" r="85" fill="url(#rsHide)" stroke="#4c4a4b" stroke-width="2"/>
 <path d="M220 230Q250 222 280 230V259Q280 283 250 300Q220 283 220 259Z" fill="url(#rsGold)" stroke="#121010" stroke-width="3"/>
 <path stroke="#211412" stroke-width="5" d="M224 242H242M224 253H242M256 266H274M251 277H266"/>
 <path fill="#902718" d="M254 239H275V257H254ZM225 262H250V281L235 279Z"/>
 <circle cx="250" cy="259" r="13" fill="#eaba52" stroke="#432b18" stroke-width="2"/>
 <text x="250" y="265" text-anchor="middle" fill="#221b17" font-size="18">♞</text>
 ${[107,393].map(x=>'<g transform="translate('+x+' 248)"><circle r="25" fill="url(#rsTrim)"/><circle r="20" fill="#101115"/><path d="M0 -14V-5" stroke="#f6bd4c" stroke-width="3"/></g>').join('')}
 </svg>`
 $('dashLayer').append(wheel)
})()
