'use strict'
// Custom dashboard, projected in the same 1440 × 810 frame as the driving HUD.
;(()=>{
 const grad=(id,colors,across=false)=>'<linearGradient id="'+id+'" x2="'+(across?1:0)+'" y2="'+(across?0:1)+'">'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('')+'</linearGradient>'
 const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
 const defs=grad('hide',['#101411','#424846','#1f2425','#121419','#060608'])+
  grad('welt',['#0a0c0b','#171b1e','#454849','#191d20','#111318','#050607'],true)+
  grad('alu',['#353b40','#d0d5d4','#5c6569','#292e31','#969d99','#e9e9da','#383b3c'],true)+
  grad('rimSteel',['#6e7170','#e3e1d8','#555c5e','#11161a','#32373b'])+
  grad('acid',['#e1ff7f','#8fd337','#325c11','#1c3412'])+
  grad('piano',['#010409','#333942','#16191b','#090909'])+
  grad('windscreen',['#070a0e','#29333b','#101215'])+
  '<pattern id="weave" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path fill="#101214" d="M0 0H9V9H0Z"/><path fill="#25272a" d="M0 0H4V8H0ZM5 4H9V9H5Z"/></pattern>'
 const dash=document.createElement('div')
 dash.id='v12dash'
 const vent=(x,y,k)=>'<g transform="translate('+x+' '+y+') skewX('+k+')"><rect width="99" height="41" rx="4" fill="url(#rimSteel)" stroke="#0a0d10" stroke-width="3"/><rect x="4" y="4" width="91" height="33" fill="#060708"/>'+repeat(5,i=>'<rect x="8" y="'+(7+i*6)+'" width="84" height="2.2" fill="#3c4444"/>')+'<rect x="44" y="5" width="8" height="30" fill="url(#alu)"/><rect x="34" y="20" width="28" height="6" rx="2" fill="url(#rimSteel)"/></g>'
 const marks=repeat(51,i=>'<path transform="rotate('+(-119+4.76*i)+' 610 559)" stroke="'+(i>=41?'#ff5337':i%5?'#78837c':'#fff')+'" stroke-width="'+(i%5?1.6:3)+'" d="M610 477v'+(i%5?5:10)+'"/>')
 dash.innerHTML=`<svg viewBox="0 0 1440 810" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>
  <path fill="url(#hide)" stroke="#050708" stroke-width="5" d="M0 0H1440V85L1254 118 479 107 316 120 275 107 0 126Z"/>
  <path fill="url(#weave)" d="M0 0H1440V18L1290 43 740 30 242 45 0 28Z"/>
  <path fill="#0c0f12" d="M172 52L777 36 805 65 787 101 280 109 217 98ZM1046 30L1440 50V94L1137 103 1072 95Z" stroke="#424444" stroke-width="2"/>
  <path fill="url(#piano)" d="M856 23L1002 25 1045 82 1003 105 869 102 822 79Z" stroke="#54575a" stroke-width="2"/>
  <path fill="#c6ccbd" opacity=".8" d="M851 73L860 61H919V75ZM944 61H1009L1016 73H944Z"/>
  <path fill="#0b0d0e" d="M978 100v35h-22v-35Z"/>
  <path fill="url(#rimSteel)" stroke="#050506" stroke-width="7" d="M843 148L868 123 1097 126 1114 143 1097 193 865 191Z"/>
  <path fill="url(#welt)" stroke="#101214" stroke-width="10" d="M56 0H223L349 121 462 399 435 464 324 454 288 256 205 119Z"/>
  <path fill="url(#weave)" d="M86 0H162L303 127 402 429 366 434 267 171Z"/>
  <path fill="url(#welt)" stroke="#080808" stroke-width="6" d="M1440 115L1332 386 1396 433 1440 352Z"/>
  <path fill="url(#acid)" d="M401 393Q472 338 598 391L601 404H398ZM1162 392Q1255 337 1385 394Z"/>
  <path fill="#141619" d="M817 380L885 363 1265 367 1369 377 1281 374 886 371Z"/>
  <path stroke="#12161b" stroke-width="13" d="M221 321L296 392 351 394" fill="none"/>
  <path fill="url(#welt)" stroke="#090a0d" stroke-width="6" d="M83 282L196 255 253 276 238 343 159 358 98 324Z"/>
  <path fill="url(#acid)" d="M85 283L197 256 252 278 191 267Z"/>
  <path fill="url(#hide)" stroke="#080b0f" stroke-width="5" d="M0 440L313 385 407 410 498 393 770 392 869 377 1283 390 1440 371V810H0Z"/>
  <path fill="url(#weave)" d="M0 447L310 392 361 426 322 479 0 545Z"/>
  <path fill="url(#piano)" stroke="#111" stroke-width="8" d="M0 562L313 496 345 681 208 810H0Z"/>
  <path fill="url(#acid)" d="M0 731L192 688 251 585 298 573 226 730 0 795Z"/>
  <path fill="url(#alu)" stroke="#070809" stroke-width="7" d="M122 568L258 537 219 645 184 650 211 570 134 587Z"/>
  <path fill="#101314" stroke="#414446" stroke-width="4" d="M1092 474L1440 452V810H1096Z"/>
  <path fill="url(#weave)" d="M1024 461L1440 438V552L1112 574Z"/>
  <path fill="#1e2225" stroke="#090b0c" stroke-width="6" d="M1128 593L1440 566V710L1197 695Z"/>
  <path fill="none" stroke="#9ace4c" stroke-dasharray="5 3" stroke-width="2" d="M0 461L314 399 390 422 817 413 1127 418 1440 401M1068 548L1433 526M0 554L283 494"/>
  <text fill="#c9ccca" font-size="27" font-style="italic" font-family="Georgia" x="1180" y="505" transform="rotate(-3 1180 505)">Lamborghini</text>
  ${vent(842,422,0)}${vent(948,422,-10)}${vent(1302,417,-13)}${vent(322,457,8)}
  <path fill="url(#alu)" stroke="#040506" stroke-width="7" d="M796 478L1068 471 1104 520 1069 810H850L806 553Z"/>
  <path fill="url(#piano)" stroke="#090b0b" stroke-width="6" d="M822 489L1058 486 1084 519 1067 663 1031 692 863 692 817 649 801 534Z"/>
  ${repeat(7,i=>'<g transform="translate('+(857+27*i)+' 664)"><rect width="22" height="27" rx="3" fill="#050604"/><rect x="3" y="5" width="15" height="19" rx="2" fill="url(#alu)"/><rect x="6" y="3" width="8" height="4" fill="#d2ff90"/></g>')}
  <path fill="url(#hide)" stroke="#090b0c" stroke-width="6" d="M851 709L1055 706 1033 810H896Z"/>
  <path fill="#ab1b14" stroke="#ff4637" stroke-width="3" d="M920 720H983L975 752H928Z"/>
  <text x="952" y="739" text-anchor="middle" fill="white" font-size="11">START</text>
  <circle cx="954" cy="799" r="36" fill="url(#rimSteel)"/><circle cx="954" cy="799" r="26" fill="#111"/>
  <path fill="url(#hide)" stroke="#070a0d" stroke-width="8" d="M368 579L391 471 466 394 722 394 809 465 844 577 748 653 429 653Z"/>
  <path fill="#080b0d" stroke="url(#rimSteel)" stroke-width="6" d="M420 556L445 482 489 436H715L786 508 752 613 477 630Z"/>
  <circle cx="610" cy="559" r="92" fill="url(#piano)" stroke="#6b736c" stroke-width="4"/>
  <circle cx="610" cy="559" r="68" fill="#080d12" stroke="#a9e44b" stroke-width="2"/>
  ${marks}
  <path id="v12Needle" d="M607 487L610 467 614 487Z" fill="#f3ff68"/>
  </svg>`
 $('dashLayer').insertBefore(dash,$('mirror'))
 const wheel=document.createElement('div')
 wheel.id='v12Wheel'
 wheel.innerHTML=`<svg viewBox="0 0 500 500" preserveAspectRatio="none">
 <defs>
  <radialGradient id="grip" r="59%"><stop offset=".73" stop-color="#020305"/><stop offset=".79" stop-color="#353937"/><stop offset=".855" stop-color="#191b1d"/><stop offset=".904" stop-color="#4f5252"/><stop offset=".966" stop-color="#07080a"/></radialGradient>
  <path id="wheelOutline" d="M92 402Q35 333 35 228C35 -39 465 -39 465 228Q465 334 406 402L350 445H150Z"/>
 </defs>
 <path fill="url(#weave)" stroke="#101214" stroke-width="8" d="M30 207L180 238 213 333 177 389 222 449 315 441 286 320 339 271 470 213 459 293 353 324 383 439 335 457H156L123 423 146 319 36 288Z"/>
 <path fill="url(#rimSteel)" stroke="#030405" stroke-width="6" d="M52 218L157 221 221 259 286 259 345 221 446 218 436 299 336 310 280 426H220L164 310 66 299Z"/>
 <path fill="url(#piano)" d="M64 228L168 233 184 297 81 282ZM436 228L332 233 316 297 419 282ZM211 340H289L267 421H233Z"/>
 <use href="#wheelOutline" fill="none" stroke="#010203" stroke-width="55"/>
 <use href="#wheelOutline" fill="none" stroke="url(#grip)" stroke-width="48"/>
 <use href="#wheelOutline" fill="none" stroke="#aeda58" stroke-width="1.8" stroke-dasharray="4 5" transform="translate(21 20) scale(.916)"/>
 <use href="#wheelOutline" fill="none" stroke="#010101" stroke-width="36" stroke-dasharray="1 4" opacity=".19"/>
 <path d="M244 3H256V55H244Z" fill="url(#acid)"/>
 <path d="M116 409L159 443H341L384 409" fill="none" stroke="#505459" stroke-width="5"/>
 <path fill="url(#welt)" stroke="#090a0d" stroke-width="7" d="M142 259L173 199 214 183 286 183 327 199 358 259 326 327 280 366 220 366 174 327Z"/>
 <path fill="url(#hide)" stroke="#494b4e" stroke-width="3" d="M161 258L188 211 215 198H286L312 211 339 258 307 320 274 348H226L193 320Z"/>
 <path fill="#131418" stroke="#d4ae55" stroke-width="3" d="M223 230Q250 221 277 230Q280 269 250 288Q220 269 223 230Z"/>
 <path fill="#dfbc5b" d="M228 242L239 245 245 241 264 244 272 238 267 249 260 250 257 262 250 271 240 262 239 251 233 249Z"/>
 ${[-1,1].map(s=>'<g transform="translate('+(250+s*138)+' 260)"><circle r="23" fill="url(#alu)"/><circle r="18" fill="#121619"/><path d="M-5-7H5M-5 7H5" stroke="#e1edcc" stroke-width="3"/></g>').join('')}
 </svg>`
 $('dashLayer').append(wheel)
})()
