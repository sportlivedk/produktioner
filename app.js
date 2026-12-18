const scriptURL = 'https://script.google.com/macros/s/AKfycbwDWxdFBq4WeKLBUZCXA5Ores39RPk4Miz0RXMy7SuvqNmxZMq-yv3-IhqcuPy8qFVG/exec';
        
let alleProgrammerGlobal = [];
let kendteBrugereGlobal = [];
let aftalteVagterGlobal = {};
let sendteVagtplanerGlobal = [];
let aktuelleProgrammerVist = []; 
let aktuelDato = new Date();
let valgtAar = aktuelDato.getFullYear();
let valgtMaaned = aktuelDato.getMonth();
let visKunIdag = false;
let visKunMineVagter = false;

let brugerRolle = ""; 
let aktuelBruger = "";
let aktueltNavn = ""; 
let aktuelPassLen = 8; 
let aktuelNotifikation = false;
let aktuelNotifMode = "none"; // "none", "mine" eller "all"

let formInitialState = ""; 
let techFormInitialState = ""; 

let kopieretTechOpsaetning = null;
let pendingTechInfoForNewProgram = null;

let lastAutoSluttidContext = null; // Tilføjet: Holder styr på forrige værdier for auto-sluttid
let txAutoStyret = true; // Holder styr på, om TX må udfyldes/opdateres automatisk
const MAX_NOTER_LAENGDE = 450; // Maks. antal anslag (inkl. mellemrum) i feltet Noter

function hentFormularState() {
    const data = {};
    const fieldsToCheck = ['Dato', 'Tid', 'TX', 'Sluttid', 'Kanal', 'Premieredato', 'Sportsgren', 'Programtitel', 'Lokation', 'Unit', 'Format', 'RX', 'P-plan', 'Noter', 'Producer', 'Kommentator', 'Ekspert', 'Reporter'];
    
    for (let id of fieldsToCheck) {
        const el = document.getElementById(id);
        if (el) data[id] = el.value.trim();
    }
    
    const checkboxes = Array.from(document.querySelectorAll('#signalDropdown input[type="checkbox"]:checked')).map(cb => cb.value).sort();
    data['Signal'] = checkboxes.join(',');
    
    const tbcBox = document.getElementById('TBC');
    data['TBC'] = tbcBox && tbcBox.checked;
    
    return JSON.stringify(data);
}

function truncateText(text, maxLength) {
    if (!text) return '';
    if (text.length > maxLength) {
        return text.substring(0, maxLength - 3) + '...';
    }
    return text;
}

function hentUgenummer(datoStr) {
    if (!datoStr) return null;
    const parts = String(datoStr).split('-');
    if (parts.length !== 3) return null;
    const d = new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)));
    if (isNaN(d.getTime())) return null;
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

async function genererPDF() { 
    if (!valgtAar) return;

    const pdfBtn = document.getElementById('btnExportPDF');
    const orgTekst = pdfBtn.innerHTML;
    pdfBtn.innerHTML = '⏳';
    pdfBtn.disabled = true;

    const kategoriFilter = document.getElementById('typeFilter').value;
    const erSportLiveFilter = (kategoriFilter === 'sportlive');

    const maanedNavne = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];
    let periodeTekst = `${valgtAar}`;
    if (visKunIdag) {
        const d = new Date();
        periodeTekst = `${d.getDate()}. ${maanedNavne[d.getMonth()]} ${d.getFullYear()}`;
    } else if (valgtMaaned !== -1) {
        periodeTekst = `${maanedNavne[valgtMaaned]} ${valgtAar}`;
    }
    const overskrift = `Produktioner, ${periodeTekst}`;

    let logoData = null;
    try {
        const imgEl = document.querySelector('.title-wrapper img');
        const canvas = document.createElement('canvas');
        canvas.width = imgEl.naturalWidth || imgEl.width || 200;
        canvas.height = imgEl.naturalHeight || imgEl.height || 50;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(imgEl, 0, 0);
        logoData = canvas.toDataURL('image/png');
    } catch(e) { console.log('Kunne ikke hente logo', e); }

    const tableBody = [];
    let tableWidths = [];

    if (erSportLiveFilter) {
        // Skabelon 1: Vis kun SPORT LIVE (med usynlig uge-kolonne yderst til venstre)
        tableWidths = [26, 50, 35, 65, '*', 140, 95, 95];
        tableBody.push([
            { text: '', border: [false, false, false, false] },
            { text: 'Dato', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Tid', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Sportsgren', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Produktion', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Sted', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Kommentator/vært', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Ekspert/gæst', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] }
        ]);
    } else {
        // Skabelon 2: Alle andre filtreringer (med usynlig uge-kolonne yderst til venstre)
        tableWidths = [26, 50, 35, 95, 65, '*', 140, 95];
        tableBody.push([
            { text: '', border: [false, false, false, false] },
            { text: 'Dato', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Tid', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Kanal', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Sportsgren', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Produktion', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Sted', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Kommentator/vært', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] }
        ]);
    }

    const searchTerm = document.getElementById('searchInput').value.toLowerCase().trim();
    let programmerTilPDF = [];

    if (!visKunMineVagter && erSportLiveFilter && valgtMaaned !== -1 && !visKunIdag) {
        // Bevarer den eksisterende SPORT LIVE-logik (hvor Optagelse bruger Premieredato)
        programmerTilPDF = alleProgrammerGlobal.filter(p => {
            const kanalNavn = String(p["Kanal"] || '');
            if (kanalNavn !== 'SPORT LIVE' && kanalNavn !== 'Optagelse') return false;

            let pdfDato = p["NormDato"] || "";
            if (kanalNavn === 'Optagelse' && p["Premieredato"]) {
                pdfDato = p["Premieredato"];
            }
            
            if (!pdfDato) return false;

            const parts = String(pdfDato).split('-');
            if (parts.length !== 3) return false;
            const pAar = parseInt(parts[0], 10);
            const pMaaned = parseInt(parts[1], 10) - 1;

            if (pAar !== valgtAar || pMaaned !== valgtMaaned) return false;

            if (searchTerm !== '') {
                const alleFelterTekst = Object.values(p).map(v => String(v)).join(' ').toLowerCase();
                if (!alleFelterTekst.includes(searchTerm)) { return false; }
            }

            return true;
        });

        programmerTilPDF.sort((a, b) => {
            const datoA = (String(a["Kanal"]) === 'Optagelse' && a["Premieredato"]) ? String(a["Premieredato"]) : String(a["NormDato"] || "");
            const datoB = (String(b["Kanal"]) === 'Optagelse' && b["Premieredato"]) ? String(b["Premieredato"]) : String(b["NormDato"] || "");
            if (datoA !== datoB) return datoA.localeCompare(datoB);
            const tidA = String(a["Tid"] || "23:59");
            const tidB = String(b["Tid"] || "23:59");
            return tidA.localeCompare(tidB);
        });
    } else {
        // For alle andre filtreringer bruges de aktuelt filtrerede programmer fra visningen
        programmerTilPDF = [...aktuelleProgrammerVist];
    }

    let aktuelUge = null;

    programmerTilPDF.forEach(p => {
        let rawDato = p["NormDato"];
        if (!visKunMineVagter && erSportLiveFilter && String(p["Kanal"]) === 'Optagelse' && p["Premieredato"]) {
            rawDato = p["Premieredato"];
        }

        // Vis kun ugenummer ud for det første program i en ny uge
        const ugeNr = hentUgenummer(rawDato);
        let visUgeTekst = '';
        if (ugeNr !== null && ugeNr !== aktuelUge) {
            aktuelUge = ugeNr;
            visUgeTekst = `${ugeNr}`; // Ret evt. til `Uge ${ugeNr}`, hvis du vil have ordet "Uge" med
        }

        const ugeCelle = {
            text: visUgeTekst,
            fontSize: 8.5,
            bold: false,
            color: '#dd5f12',
            alignment: 'right',
            noWrap: true,
            border: [false, false, false, false]
        };

        let datoStr = "";
        if (rawDato) {
            const parts = String(rawDato).split('-');
            if(parts.length === 3) datoStr = parts[2] + "." + parts[1] + "." + parts[0].substring(2,4);
        }

        let pTid = String(p["Tid"] || '-');
        let pTX = String(p["TX"] || '-');
        
        if (!visKunMineVagter && erSportLiveFilter && String(p["Kanal"]) === 'Optagelse') {
            pTid = '-';
            pTX = '-';
        } else {
            if (pTid !== '-' && pTid.includes('T')) pTid = new Date(pTid).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
            else if (pTid !== '-') pTid = pTid.substring(0, 5);

            if (pTX !== '-' && pTX.includes('T')) pTX = new Date(pTX).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
            else if (pTX !== '-') pTX = pTX.substring(0, 5);
        }

        let visTid = (!visKunMineVagter && erSportLiveFilter) ? pTX : (pTX !== '-' ? pTX : pTid);

        let pSted = p["Lokation"] && String(p["Lokation"]).trim() !== '' ? String(p["Lokation"]).trim() : 'TBA';
        let truncSted = truncateText(pSted, 30);

        let rawProduktion = p["Programtitel"] ? String(p["Programtitel"]).trim() : '';
        let hasTBC = p["TBC"] && String(p["TBC"]).toUpperCase() === 'X';
        
        let prodLimit = hasTBC ? 50 : 55;
        let truncProduktion = truncateText(rawProduktion, prodLimit);

        let produktionCelle = { text: truncProduktion, noWrap: true }; 
        if (hasTBC) {
            produktionCelle = {
                text: [
                    { text: truncProduktion },
                    { text: ' TBC', color: 'red', bold: true }
                ],
                noWrap: true
            };
        }

        let kommTxt = String(p["Kommentator"] || '');
        if (String(p["Kanal"]) === 'Optagelse' && String(p["Unit"]) === 'EFP') {
            if (kommTxt.trim() === '' && p["Reporter"] && String(p["Reporter"]).trim() !== '') {
                kommTxt = String(p["Reporter"]).trim();
            }
        }

        if (erSportLiveFilter) {
            tableBody.push([
                ugeCelle,
                { text: datoStr, fontSize: 9 },
                { text: visTid, fontSize: 9, bold: true },
                { text: String(p["Sportsgren"] || ''), fontSize: 9 },
                { ...produktionCelle, fontSize: 9 },
                { text: truncSted, fontSize: 9, noWrap: true },
                { text: kommTxt, fontSize: 9 },
                { text: String(p["Ekspert"] || ''), fontSize: 9 }
            ]);
        } else {
            tableBody.push([
                ugeCelle,
                { text: datoStr, fontSize: 9 },
                { text: visTid, fontSize: 9, bold: true },
                { text: String(p["Kanal"] || ''), fontSize: 9, noWrap: true },
                { text: String(p["Sportsgren"] || ''), fontSize: 9 },
                { ...produktionCelle, fontSize: 9 },
                { text: truncSted, fontSize: 9, noWrap: true },
                { text: kommTxt, fontSize: 9 }
            ]);
        }
    });

    let headerLinje2 = 'Oversigten viser både SPORT LIVE og eksterne modtagere.';
    if (visKunMineVagter) {
        headerLinje2 = `Oversigten viser kun vagter for ${aktueltNavn}.`;
    } else if (kategoriFilter === 'sportlive') {
        headerLinje2 = 'Se detaljeret programoversigt på sport-live.dk/programoversigt.';
    } else if (kategoriFilter === 'fremtidige') {
        headerLinje2 = 'Oversigten viser kun fremtidige programmer.';
    } else if (kategoriFilter === 'ekstern') {
        headerLinje2 = 'Oversigten viser kun programmer til eksterne modtagere.';
    } else if (kategoriFilter === 'ob') {
        headerLinje2 = 'Oversigten viser alle OB-produktioner.';
    } else if (kategoriFilter === 'tbc') {
        headerLinje2 = 'Oversigten viser programmer, som ikke er bekræftede.';
    } else if (kategoriFilter === 'bemanding') {
        headerLinje2 = 'Oversigten viser programmer, som mangler bemanding.';
    }

    const docDefinition = {
        pageOrientation: 'landscape',
        pageMargins: [8, 115, 40, 30], 
        defaultStyle: { color: '#000000' },
        header: function() {
            return {
                margin: [32, 20, 40, 0],
                columns: [
                    {
                        stack: [
                            logoData ? { image: logoData, width: 270 } : { text: 'SPORT LIVE', fontSize: 36, bold: true, color: '#dc5e11' },
                            { text: overskrift, fontSize: 19, bold: true, margin: [10, 6, 0, 0], color: '#000000' } 
                        ],
                        width: '*'
                    },
                    {
                        stack: [
                            { text: 'Tid indikerer start på programmet eller transmissionen inkl. optakt.', italics: true, fontSize: 10, alignment: 'right', color: '#000000' },
                            { text: headerLinje2, italics: true, fontSize: 10, alignment: 'right', color: '#000000', margin: [0, 6, 0, 0] }
                        ],
                        width: 'auto',
                        margin: [0, 42, 10, 0] 
                    }
                ]
            };
        },
        content: [
            {
                table: {
                    headerRows: 1,
                    widths: tableWidths,
                    body: tableBody
                },
                layout: {
                    fillColor: function (rowIndex, node, columnIndex) {
                        if (columnIndex === 0) return null;
                        return (rowIndex > 0 && rowIndex % 2 === 0) ? '#f8f9fa' : null;
                    },
                    hLineWidth: function (i, node) { return (i === 0 || i === node.table.body.length) ? 0 : 0.5; },
                    vLineWidth: function (i, node) { return 0; },
                    hLineColor: function (i, node) { return '#e1e4e8'; },
                    paddingLeft: function(i, node) { return i === 0 ? 0 : 4; },
                    paddingRight: function(i, node) { return i === 0 ? 6 : 4; },
                    paddingTop: function(i, node) { return 6; },
                    paddingBottom: function(i, node) { return 6; }
                }
            }
        ]
    };

    try {
        pdfMake.createPdf(docDefinition).download(`SPORT LIVE (${periodeTekst}).pdf`);
    } catch(e) {
        alert('Der skete en fejl ved generering af PDF.');
        console.error(e);
    }

    pdfBtn.innerHTML = orgTekst;
    pdfBtn.disabled = false;
}

async function logInd() {
    const user = document.getElementById('loginUsername').value.trim();
    const pass = document.getElementById('loginPassword').value;
    const errorDiv = document.getElementById('loginError');
    const btn = document.getElementById('btnLogin');
    const loader = document.getElementById('loginLoader');

    if (!user || !pass) {
        errorDiv.textContent = "Udfyld venligst begge felter";
        errorDiv.style.display = "block";
        return;
    }

    errorDiv.style.display = "none";
    btn.style.display = "none";
    loader.style.display = "block";

    try {
        const response = await fetch(scriptURL, {
            method: 'POST',
            body: JSON.stringify({ action: "login", username: user, password: pass }),
            headers: { 'Content-Type': 'text/plain;charset=utf-8' }
        });
        
        const result = await response.json();
        
        if (result.success) {
            brugerRolle = normaliserInternRolle(result.rolle || "Læser");
            aktuelBruger = user;
            aktueltNavn = result.navn || user; 
            aktuelPassLen = result.passLength || 8; 
            if (result.notifMode === "all" || result.notifMode === "mine" || result.notifMode === "none") {
                aktuelNotifMode = result.notifMode;
            } else if (result.notifikation === "X") {
                aktuelNotifMode = "all";
            } else if (result.notifikation2 === "X") {
                aktuelNotifMode = "mine";
            } else {
                aktuelNotifMode = "none";
            }
            aktuelNotifikation = (aktuelNotifMode === "all");
            
            localStorage.setItem('sportlive_user', aktuelBruger);
            localStorage.setItem('sportlive_role', brugerRolle);
            localStorage.setItem('sportlive_navn', aktueltNavn);
            localStorage.setItem('sportlive_passlen', aktuelPassLen); 
            localStorage.setItem('sportlive_notif_mode', aktuelNotifMode);
            localStorage.setItem('sportlive_notif', aktuelNotifikation ? "true" : "false"); 
            
            afslutLogin();
        } else {
            errorDiv.textContent = result.message || "Forkert brugernavn eller adgangskode";
            errorDiv.style.display = "block";
            btn.style.display = "block";
            loader.style.display = "none";
        }
    } catch (error) {
        console.error("Login fejl:", error);
        errorDiv.textContent = "Der opstod en netværksfejl. Prøv igen.";
        errorDiv.style.display = "block";
        btn.style.display = "block";
        loader.style.display = "none";
    }
}

function afslutLogin() {
    if (document.getElementById('btnDownloadRapport')) document.getElementById('btnDownloadRapport').style.display = "none";
    if (document.getElementById('btnSendVagtplan')) document.getElementById('btnSendVagtplan').style.display = "none";
    if (document.getElementById('btnMineVagter')) document.getElementById('btnMineVagter').style.display = "none";
    if (brugerRolle === "Superadmin") visKunMineVagter = false;
    document.getElementById('loginOverlay').style.display = "none";
    document.getElementById('userInfoContainer').style.display = "block";
    document.getElementById('displayUsername').textContent = aktueltNavn;
    loadProgrammer();
}

function logUd(event) {
    if(event) event.preventDefault();
    
    localStorage.removeItem('sportlive_user');
    localStorage.removeItem('sportlive_role');
    localStorage.removeItem('sportlive_navn'); 
    localStorage.removeItem('sportlive_passlen'); 
    localStorage.removeItem('sportlive_notif'); 
    localStorage.removeItem('sportlive_notif_mode'); 
    
    brugerRolle = "";
    aktuelBruger = "";
    aktueltNavn = "";
    aktuelPassLen = 8;
    aktuelNotifikation = false;
    aktuelNotifMode = "none";
    visKunMineVagter = false;
    
    alleProgrammerGlobal = [];
    aktuelleProgrammerVist = [];
    document.getElementById('programTable').style.display = "none";
    document.getElementById('ingenResultater').style.display = "none";
    document.getElementById('userInfoContainer').style.display = "none";
    
    document.getElementById('loginPassword').value = "";
    document.getElementById('btnLogin').style.display = "block";
    document.getElementById('loginLoader').style.display = "none";
    
    document.getElementById('loginOverlay').style.display = "flex"; 
    document.getElementById('loginUsername').focus();
}

function saetValgtProfilNotifMode(mode) {
    const gyldig = (mode === 'all' || mode === 'mine') ? mode : 'none';
    const radio = document.querySelector(`input[name="profileNotifMode"][value="${gyldig}"]`);
    if (radio) radio.checked = true;
}

function hentValgtProfilNotifMode() {
    const valgt = document.querySelector('input[name="profileNotifMode"]:checked');
    return valgt ? valgt.value : 'none';
}

function normaliserInternRolle(raaRolle) {
    const ren = String(raaRolle || '').trim();
    const low = ren.toLowerCase();
    if (!ren || low === 'læser' || low === 'standardbruger') return 'Læser';
    if (low === 'admin' || low === 'administrator') return 'Admin';
    if (low === 'superadmin' || low === 'superadministrator') return 'Superadmin';
    return ren;
}

function formaterRolleVisning(raaRolle) {
    const ren = String(raaRolle || '').trim();
    const low = ren.toLowerCase();
    if (low === 'læser' || low === 'standardbruger') return 'Standardbruger';
    if (low === 'admin' || low === 'administrator') return 'Administrator';
    if (low === 'superadmin' || low === 'superadministrator') return 'Superadministrator';
    return ren;
}

function aabenProfil(e) {
    if(e) e.preventDefault();
    
    document.getElementById('profileView').style.display = 'block';
    document.getElementById('changePasswordView').style.display = 'none';
    document.getElementById('passwordSuccessView').style.display = 'none';
    
    document.getElementById('profileNameText').textContent = aktueltNavn;
    const profileRoleEl = document.getElementById('profileRoleText');
    if (profileRoleEl) {
        const raaRolle = brugerRolle || localStorage.getItem('sportlive_role') || '';
        profileRoleEl.textContent = formaterRolleVisning(raaRolle);
    }
    document.getElementById('profileUsernameText').textContent = aktuelBruger;
    
    let pLen = localStorage.getItem('sportlive_passlen') || 8;
    document.getElementById('profilePasswordText').textContent = "*".repeat(pLen);
    
    saetValgtProfilNotifMode(aktuelNotifMode);
    
    document.getElementById('profileModal').style.display = 'flex';
}

function gemProfil() {
    const valgtMode = hentValgtProfilNotifMode();
    
    if (valgtMode !== aktuelNotifMode) {
        aktuelNotifMode = valgtMode;
        aktuelNotifikation = (valgtMode === "all");
        localStorage.setItem('sportlive_notif_mode', aktuelNotifMode);
        localStorage.setItem('sportlive_notif', aktuelNotifikation ? "true" : "false");
        
        fetch(scriptURL, {
            method: 'POST',
            body: JSON.stringify({ 
                action: "update_notification", 
                username: aktuelBruger,
                notif_mode: valgtMode,
                wants_notification: (valgtMode === "all")
            }),
            headers: { 'Content-Type': 'text/plain;charset=utf-8' }
        }).catch(e => console.error("Fejl ved baggrundsopdatering:", e));
    }
    
    document.getElementById('profileModal').style.display = 'none';
}

async function forsogLukProfil() {
    if (hentValgtProfilNotifMode() !== aktuelNotifMode) {
        const bekræft = await visCustomDialog("Er du sikker på, at du vil afslutte uden at gemme?\n\nEventuelle ugemte indtastninger vil gå tabt.", "confirm");
        if (bekræft) {
            saetValgtProfilNotifMode(aktuelNotifMode);
            document.getElementById('profileModal').style.display = 'none';
        }
    } else {
        document.getElementById('profileModal').style.display = 'none';
    }
}

function visSkiftAdgangskode(e) {
    if(e) e.preventDefault();
    document.getElementById('profileView').style.display = 'none';
    document.getElementById('changePasswordView').style.display = 'block';
    document.getElementById('passwordErrorMsg').style.display = 'none';
    
    document.getElementById('inputCurrentPassword').value = '';
    document.getElementById('inputNewPassword').value = '';
    document.getElementById('inputRepeatNewPassword').value = '';
}

function visProfilInfo() {
    document.getElementById('profileView').style.display = 'block';
    document.getElementById('changePasswordView').style.display = 'none';
}

async function udfoerSkiftAdgangskode() {
    const curPass = document.getElementById('inputCurrentPassword').value;
    const newPass = document.getElementById('inputNewPassword').value;
    const repPass = document.getElementById('inputRepeatNewPassword').value;
    const errorMsg = document.getElementById('passwordErrorMsg');
    const btnConfirm = document.getElementById('btnConfirmPass');
    
    if (!curPass || !newPass || !repPass) {
        errorMsg.textContent = "Udfyld venligst alle felter.";
        errorMsg.style.display = 'block';
        return;
    }
    if (newPass !== repPass) {
        errorMsg.textContent = "De nye adgangskoder er ikke ens.";
        errorMsg.style.display = 'block';
        return;
    }
    
    errorMsg.style.display = 'none';
    const originalText = btnConfirm.textContent;
    btnConfirm.textContent = "Gemmer...";
    btnConfirm.disabled = true;
    
    try {
        const response = await fetch(scriptURL, {
            method: 'POST',
            body: JSON.stringify({ 
                action: "change_password", 
                username: aktuelBruger,
                current_password: curPass,
                new_password: newPass
            }),
            headers: { 'Content-Type': 'text/plain;charset=utf-8' }
        });
        
        const result = await response.json();
        
        if (result.success) {
            document.getElementById('changePasswordView').style.display = 'none';
            document.getElementById('passwordSuccessView').style.display = 'block';
            
            setTimeout(() => {
                logUd();
                document.getElementById('profileModal').style.display = 'none';
            }, 7000);
        } else {
            errorMsg.textContent = result.message || "Der opstod en fejl.";
            errorMsg.style.display = 'block';
        }
    } catch (error) {
        console.error(error);
        errorMsg.textContent = "Netværksfejl. Prøv at opdatere siden.";
        errorMsg.style.display = 'block';
    } finally {
        btnConfirm.textContent = originalText;
        btnConfirm.disabled = false;
    }
}

document.addEventListener('click', function(e) {
    if (!e.target.closest('.multi-select-container')) {
        const dropdown = document.getElementById('signalDropdown');
        if (dropdown && dropdown.classList.contains('show')) {
            dropdown.classList.remove('show');
        }
    }
});

function toggleMultiSelect() {
    document.getElementById('signalDropdown').classList.toggle('show');
}

function updateSignalHeader() {
    const checkboxes = document.querySelectorAll('#signalDropdown input[type="checkbox"]:checked');
    const valgteSignaler = Array.from(checkboxes).map(cb => cb.value).join(', ');
    document.getElementById('signalHeaderText').textContent = valgteSignaler || 'Vælg...';
}

function visCustomDialog(message, type, yesText, noText) {
    return new Promise((resolve) => {
        const overlay = document.getElementById('customDialog');
        const msgEl = document.getElementById('dialogMessage');
        const actionsEl = document.getElementById('dialogActions');
        
        msgEl.textContent = message;
        actionsEl.innerHTML = ''; 
        
        if (type === 'alert') {
            const btnOk = document.createElement('button');
            btnOk.className = 'btn-dialog primary';
            btnOk.textContent = yesText || 'OK';
            btnOk.onclick = () => { overlay.style.display = 'none'; resolve(true); };
            actionsEl.appendChild(btnOk);
        } else if (type === 'confirm') {
            const btnNo = document.createElement('button');
            btnNo.className = 'btn-dialog secondary';
            btnNo.textContent = noText || 'Nej, annuller';
            btnNo.onclick = () => { overlay.style.display = 'none'; resolve(false); };
            
            const btnYes = document.createElement('button');
            btnYes.className = 'btn-dialog primary';
            btnYes.textContent = yesText || 'Ja, fortsæt';
            btnYes.onclick = () => { overlay.style.display = 'none'; resolve(true); };
            
            actionsEl.appendChild(btnNo);
            actionsEl.appendChild(btnYes);
        } else if (type === 'delete') {
            const btnNo = document.createElement('button');
            btnNo.className = 'btn-dialog secondary';
            btnNo.textContent = 'Annuller';
            btnNo.onclick = () => { overlay.style.display = 'none'; resolve(false); };
            
            const btnYes = document.createElement('button');
            btnYes.className = 'btn-dialog danger';
            btnYes.textContent = 'Slet program';
            btnYes.onclick = () => { overlay.style.display = 'none'; resolve(true); };
            
            actionsEl.appendChild(btnNo);
            actionsEl.appendChild(btnYes);
        }
        
        overlay.style.display = 'flex';
    });
}

function opdaterFiltreUI() {
    document.querySelectorAll('.year-option').forEach(el => el.classList.remove('active'));
    if (!visKunIdag) {
        let aktivtAarEl = document.getElementById('year-' + valgtAar);
        if(aktivtAarEl) aktivtAarEl.classList.add('active');
    }

    document.querySelectorAll('.month-btn:not(.btn-vagtplan):not(.btn-rapport)').forEach(btn => btn.classList.remove('active'));
    if (!visKunIdag) {
        let aktivMaanedEl = document.getElementById('btn-month-' + valgtMaaned);
        if(aktivMaanedEl) aktivMaanedEl.classList.add('active');
    }
    
    const idagBtn = document.getElementById('btn-idag');
    if (visKunIdag) idagBtn.classList.add('active');
    else idagBtn.classList.remove('active');

    const mobileSelect = document.getElementById('mobileMonthFilter');
    if (mobileSelect) {
        if (visKunIdag) {
            mobileSelect.value = 'idag';
        } else {
            mobileSelect.value = valgtMaaned.toString();
        }
    }

    // Styr synlighed og aktiv/nedtonet tilstand for "Rapport"-knappen
    const rapportBtn = document.getElementById('btnDownloadRapport');
    if (rapportBtn) {
        if (brugerRolle === "Superadmin") {
            rapportBtn.style.display = 'inline-flex';
            rapportBtn.disabled = visKunIdag;
        } else {
            rapportBtn.style.display = 'none';
        }
    }

    // Styr synlighed og aktiv/nedtonet tilstand for "Send vagtplan"-knappen
    const vagtplanBtn = document.getElementById('btnSendVagtplan');
    if (vagtplanBtn) {
        if (brugerRolle === "Superadmin") {
            vagtplanBtn.style.display = 'inline-flex';
            
            const sysNu = new Date();
            const aktueltAarNu = sysNu.getFullYear();
            const aktuelMaanedNu = sysNu.getMonth();
            const erSpecifikMaaned = (!visKunIdag && valgtMaaned !== -1);
            const erAktuelEllerFremtid = (valgtAar > aktueltAarNu) || (valgtAar === aktueltAarNu && valgtMaaned >= aktuelMaanedNu);
            const maanedKey = `${valgtAar}-${String(valgtMaaned + 1).padStart(2, '0')}`;
            const erAlleredeSendt = sendteVagtplanerGlobal.includes(maanedKey);

            const erInaktiv = (!erSpecifikMaaned || !erAktuelEllerFremtid || erAlleredeSendt);
            const visFlueben = (erSpecifikMaaned && (!erAktuelEllerFremtid || erAlleredeSendt));
            vagtplanBtn.disabled = erInaktiv;

            const pilSvg = '<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h13"></path><path d="m12 6 6 6-6 6"></path></svg>';
            const fluebenSvg = '<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';

            vagtplanBtn.innerHTML = 'Send vagtplan' + (visFlueben ? fluebenSvg : pilSvg);
        } else {
            vagtplanBtn.style.display = 'none';
        }
    }

    // Styr synlighed og aktiv tilstand for "Mine vagter"-knappen (kun Admin og Læser)
    const mineVagterBtn = document.getElementById('btnMineVagter');
    if (mineVagterBtn) {
        if (brugerRolle !== "" && brugerRolle !== "Superadmin") {
            mineVagterBtn.style.display = 'inline-flex';
            if (visKunMineVagter) mineVagterBtn.classList.add('active');
            else mineVagterBtn.classList.remove('active');
        } else {
            visKunMineVagter = false;
            mineVagterBtn.classList.remove('active');
            mineVagterBtn.style.display = 'none';
        }
    }
}

function handterFilterSkift() {
    const dropdown = document.getElementById('typeFilter');
    if (dropdown) opdaterVisning();
    const container = document.querySelector('.table-container');
    if (container) container.scrollTop = 0;
}

function handterMobileMaanedSkift(val) {
    if (val === 'idag') {
        visKunIdag = true;
        opdaterFiltreUI();
        opdaterVisning();
    } else {
        visKunIdag = false;
        valgtMaaned = parseInt(val);
        opdaterFiltreUI();
        opdaterVisning();
    }
    document.querySelector('.table-container').scrollTop = 0;
}

function opdaterTechDatalists() {
    const fieldsMap = {
        'TechMainIP': 'MAIN SRT IP', 'TechMainPort': 'MAIN SRT Port', 'TechMainPass': 'MAIN Passphrase', 'TechMainStreamID': 'MAIN Stream ID',
        'TechBackupIP': 'BACKUP SRT IP', 'TechBackupPort': 'BACKUP SRT Port', 'TechBackupPass': 'BACKUP Passphrase', 'TechBackupStreamID': 'BACKUP Stream ID',
        'TechSrtListenerIP': 'SRT Listener IP', 'TechSrtListenerPort': 'SRT Listener Port', 'TechSrtListenerPass': 'SRT Listener Passphrase', 'TechSrtListenerStreamID': 'SRT Listener Stream ID',
        'TechBrtListenerIP': 'BRT Listener IP', 'TechBrtListenerPort': 'BRT Listener Port', 'TechBrtListenerPass': 'BRT Listener Passphrase', 'TechBrtListenerStreamID': 'BRT Listener Stream ID',
        'TechMcrTlf': 'MCR telefon', 'TechMcrEmail': 'MCR e-mail', 'TechMcrTitel': 'MCR titel',
        'TechKontakt1Tlf': 'Kontakt 1 telefon', 'TechKontakt1Email': 'Kontakt 1 e-mail', 'TechKontakt1Titel': 'Kontakt 1 titel',
        'TechKontakt2Tlf': 'Kontakt 2 telefon', 'TechKontakt2Email': 'Kontakt 2 e-mail', 'TechKontakt2Titel': 'Kontakt 2 titel'
    };

    for (const [elementId, dbKey] of Object.entries(fieldsMap)) {
        const datalist = document.getElementById('liste-' + elementId);
        if (datalist) {
            const uniqueValues = [...new Set(alleProgrammerGlobal.map(p => p[dbKey]).filter(val => val && String(val).trim() !== ''))].sort();
            
            datalist.innerHTML = '';
            uniqueValues.forEach(val => {
                const option = document.createElement('option');
                option.value = String(val).trim();
                datalist.appendChild(option);
            });
        }
    }
}

function opdaterTechLinks() {
    const tekst = document.getElementById('TechYderligere').value;
    const container = document.getElementById('TechYderligereLinks');
    if (!container) return;
    container.innerHTML = ''; 

    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const links = tekst.match(urlRegex);

    if (links && links.length > 0) {
        const unikkeLinks = [...new Set(links)];
        unikkeLinks.forEach(url => {
            const a = document.createElement('a');
            a.href = url;
            a.target = '_blank';
            const visningsTekst = url.length > 60 ? url.substring(0, 57) + '...' : url;
            a.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 6px;"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>${visningsTekst}`;
            a.style.color = '#0056b3';
            a.style.fontSize = '13px';
            a.style.textDecoration = 'none';
            a.style.fontWeight = '500';
            a.style.display = 'inline-flex';
            a.style.alignItems = 'center';
            a.style.padding = '6px 10px';
            a.style.backgroundColor = '#e8f4fd';
            a.style.borderRadius = '4px';
            a.style.border = '1px solid #b8daff';
            a.style.width = 'fit-content';
            
            a.onmouseover = function() { this.style.backgroundColor = '#d1e7fd'; this.style.textDecoration = 'underline'; };
            a.onmouseout = function() { this.style.backgroundColor = '#e8f4fd'; this.style.textDecoration = 'none'; };

            container.appendChild(a);
        });
    }
}

// --- HJÆLPEFUNKTIONER TIL DATO/TID OG END-2-END TESTS ---
function normaliserDatoStr(rawDato) {
    if (!rawDato) return '';
    const s = String(rawDato).trim();
    if (s === '' || s === '-') return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const dmMatch = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
    if (dmMatch) {
        return `${dmMatch[3]}-${dmMatch[2].padStart(2, '0')}-${dmMatch[1].padStart(2, '0')}`;
    }
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    return '';
}

function normaliserKlokkeslaet(rawTid) {
    if (!rawTid) return '';
    const str = String(rawTid).trim();
    if (str === '' || str === '-') return '';
    if (str.includes('T')) {
        const d = new Date(str);
        if (!isNaN(d.getTime())) {
            return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
        }
    }
    const m = str.match(/^(\d{1,2})[:.](\d{2})/);
    if (m) {
        return String(m[1]).padStart(2, '0') + ':' + m[2];
    }
    return '';
}

function konverterUtcTilDanskDatoTid(utcDatoStr, utcTidStr) {
    const normDato = normaliserDatoStr(utcDatoStr);
    const normTid = normaliserKlokkeslaet(utcTidStr);
    if (!normDato || !normTid) return null;

    const [aar, maaned, dag] = normDato.split('-').map(Number);
    const [timer, minutter] = normTid.split(':').map(Number);
    const utcDate = new Date(Date.UTC(aar, maaned - 1, dag, timer, minutter, 0));
    if (isNaN(utcDate.getTime())) return null;

    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Copenhagen',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    }).formatToParts(utcDate);

    const getPart = (type) => (parts.find(p => p.type === type) || {}).value || '';
    const dkDato = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
    let dkTime = getPart('hour');
    if (dkTime === '24') dkTime = '00';
    const dkTid = `${dkTime}:${getPart('minute')}`;

    const dLocal = new Date(Number(getPart('year')), Number(getPart('month')) - 1, Number(getPart('day')));
    const ugedage = ["Søndag", "Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag", "Lørdag"];

    return {
        dato: dkDato,
        tid: dkTid,
        ugedag: ugedage[dLocal.getDay()]
    };
}

// --- KOPIER/SÆT IND FUNKTIONER TIL TEKNISK INFO ---
function kopierTechOpsaetning() {
    kopieretTechOpsaetning = {
        "Format": document.getElementById('TechFormat').value,
        "RX": document.getElementById('TechRX').value,
        "MAIN SRT IP": document.getElementById('TechMainIP').value,
        "MAIN SRT Port": document.getElementById('TechMainPort').value,
        "MAIN Passphrase": document.getElementById('TechMainPass').value,
        "MAIN Stream ID": document.getElementById('TechMainStreamID').value,
        "BACKUP SRT IP": document.getElementById('TechBackupIP').value,
        "BACKUP SRT Port": document.getElementById('TechBackupPort').value,
        "BACKUP Passphrase": document.getElementById('TechBackupPass').value,
        "BACKUP Stream ID": document.getElementById('TechBackupStreamID').value,
        "SRT Listener": document.getElementById('TechSrtListener').checked,
        "SRT Listener IP": document.getElementById('TechSrtListenerIP').value,
        "SRT Listener Port": document.getElementById('TechSrtListenerPort').value,
        "SRT Listener Passphrase": document.getElementById('TechSrtListenerPass').value,
        "SRT Listener Stream ID": document.getElementById('TechSrtListenerStreamID').value,
        "BRT Listener": document.getElementById('TechBrtListener').checked,
        "BRT Listener IP": document.getElementById('TechBrtListenerIP').value,
        "BRT Listener Port": document.getElementById('TechBrtListenerPort').value,
        "BRT Listener Passphrase": document.getElementById('TechBrtListenerPass').value,
        "BRT Listener Stream ID": document.getElementById('TechBrtListenerStreamID').value,
        "A1": document.getElementById('TechA1').value,
        "A2": document.getElementById('TechA2').value,
        "A3": document.getElementById('TechA3').value,
        "A4": document.getElementById('TechA4').value,
        "A5": document.getElementById('TechA5').value,
        "A6": document.getElementById('TechA6').value,
        "E2E Test": document.getElementById('TechE2ETest').checked,
        "E2E 1 dato": document.getElementById('TechE2EDato1').value,
        "UTC start": document.getElementById('TechUtcStart').value,
        "UTC slut": document.getElementById('TechUtcSlut').value,
        "E2E 2 dato": document.getElementById('TechE2EDato2').value,
        "UTC start 2": document.getElementById('TechUtcStart2').value,
        "UTC slut 2": document.getElementById('TechUtcSlut2').value,
        "MCR telefon": document.getElementById('TechMcrTlf').value,
        "MCR e-mail": document.getElementById('TechMcrEmail').value,
        "MCR titel": document.getElementById('TechMcrTitel').value,
        "Kontakt 1 telefon": document.getElementById('TechKontakt1Tlf').value,
        "Kontakt 1 e-mail": document.getElementById('TechKontakt1Email').value,
        "Kontakt 1 titel": document.getElementById('TechKontakt1Titel').value,
        "Kontakt 2 telefon": document.getElementById('TechKontakt2Tlf').value,
        "Kontakt 2 e-mail": document.getElementById('TechKontakt2Email').value,
        "Kontakt 2 titel": document.getElementById('TechKontakt2Titel').value,
        "Yderligere info": document.getElementById('TechYderligere').value
    };
    
    const btn = document.getElementById('btnKopierTech');
    const orgText = btn.innerHTML;
    btn.innerHTML = '✔ Kopieret';
    btn.style.backgroundColor = '#218838';
    setTimeout(() => {
        btn.innerHTML = orgText;
        btn.style.backgroundColor = '#6c757d';
    }, 1500);

    const btnSaetInd = document.getElementById('btnSaetIndTech');
    if (btnSaetInd) {
        btnSaetInd.disabled = false;
        btnSaetInd.style.opacity = '1';
    }
}

function saetIndTechOpsaetning() {
    if (!kopieretTechOpsaetning) return;

    document.getElementById('TechFormat').value = kopieretTechOpsaetning["Format"];
    document.getElementById('TechRX').value = kopieretTechOpsaetning["RX"];
    
    document.getElementById('TechMainIP').value = kopieretTechOpsaetning["MAIN SRT IP"];
    document.getElementById('TechMainPort').value = kopieretTechOpsaetning["MAIN SRT Port"];
    document.getElementById('TechMainPass').value = kopieretTechOpsaetning["MAIN Passphrase"];
    document.getElementById('TechMainStreamID').value = kopieretTechOpsaetning["MAIN Stream ID"];
    
    document.getElementById('TechBackupIP').value = kopieretTechOpsaetning["BACKUP SRT IP"];
    document.getElementById('TechBackupPort').value = kopieretTechOpsaetning["BACKUP SRT Port"];
    document.getElementById('TechBackupPass').value = kopieretTechOpsaetning["BACKUP Passphrase"];
    document.getElementById('TechBackupStreamID').value = kopieretTechOpsaetning["BACKUP Stream ID"];
    
    document.getElementById('TechSrtListener').checked = kopieretTechOpsaetning["SRT Listener"];
    document.getElementById('TechSrtListenerIP').value = kopieretTechOpsaetning["SRT Listener IP"];
    document.getElementById('TechSrtListenerPort').value = kopieretTechOpsaetning["SRT Listener Port"];
    document.getElementById('TechSrtListenerPass').value = kopieretTechOpsaetning["SRT Listener Passphrase"];
    document.getElementById('TechSrtListenerStreamID').value = kopieretTechOpsaetning["SRT Listener Stream ID"];
    
    document.getElementById('TechBrtListener').checked = kopieretTechOpsaetning["BRT Listener"];
    document.getElementById('TechBrtListenerIP').value = kopieretTechOpsaetning["BRT Listener IP"];
    document.getElementById('TechBrtListenerPort').value = kopieretTechOpsaetning["BRT Listener Port"];
    document.getElementById('TechBrtListenerPass').value = kopieretTechOpsaetning["BRT Listener Passphrase"];
    document.getElementById('TechBrtListenerStreamID').value = kopieretTechOpsaetning["BRT Listener Stream ID"];
    
    document.getElementById('TechA1').value = kopieretTechOpsaetning["A1"];
    document.getElementById('TechA2').value = kopieretTechOpsaetning["A2"];
    document.getElementById('TechA3').value = kopieretTechOpsaetning["A3"];
    document.getElementById('TechA4').value = kopieretTechOpsaetning["A4"];
    document.getElementById('TechA5').value = kopieretTechOpsaetning["A5"];
    document.getElementById('TechA6').value = kopieretTechOpsaetning["A6"];
    
    document.getElementById('TechE2ETest').checked = kopieretTechOpsaetning["E2E Test"];
    document.getElementById('TechE2EDato1').value = kopieretTechOpsaetning["E2E 1 dato"] || '';
    document.getElementById('TechUtcStart').value = kopieretTechOpsaetning["UTC start"] || '';
    document.getElementById('TechUtcSlut').value = kopieretTechOpsaetning["UTC slut"] || '';
    document.getElementById('TechE2EDato2').value = kopieretTechOpsaetning["E2E 2 dato"] || '';
    document.getElementById('TechUtcStart2').value = kopieretTechOpsaetning["UTC start 2"] || '';
    document.getElementById('TechUtcSlut2').value = kopieretTechOpsaetning["UTC slut 2"] || '';
    
    document.getElementById('TechMcrTlf').value = kopieretTechOpsaetning["MCR telefon"];
    document.getElementById('TechMcrEmail').value = kopieretTechOpsaetning["MCR e-mail"];
    document.getElementById('TechMcrTitel').value = kopieretTechOpsaetning["MCR titel"];
    
    document.getElementById('TechKontakt1Tlf').value = kopieretTechOpsaetning["Kontakt 1 telefon"];
    document.getElementById('TechKontakt1Email').value = kopieretTechOpsaetning["Kontakt 1 e-mail"];
    document.getElementById('TechKontakt1Titel').value = kopieretTechOpsaetning["Kontakt 1 titel"];
    
    document.getElementById('TechKontakt2Tlf').value = kopieretTechOpsaetning["Kontakt 2 telefon"];
    document.getElementById('TechKontakt2Email').value = kopieretTechOpsaetning["Kontakt 2 e-mail"];
    document.getElementById('TechKontakt2Titel').value = kopieretTechOpsaetning["Kontakt 2 titel"];
    
    document.getElementById('TechYderligere').value = kopieretTechOpsaetning["Yderligere info"];

    toggleTechListeners();
    calcE2ETime();
    opdaterTechLinks(); // Sikrer at knapperne til links også opdateres automatisk

    const btn = document.getElementById('btnSaetIndTech');
    const orgText = btn.innerHTML;
    btn.innerHTML = '✔ Sat ind';
    setTimeout(() => {
        btn.innerHTML = orgText;
    }, 1500);
}

async function rydTechOpsaetning() {
    const bekraeft = await visCustomDialog("Er du sikker på, at du vil slette alt indhold i dette vindue?", "confirm");
    if (!bekraeft) return;

    const textFields = [
        'TechFormat', 'TechRX', 'TechMainIP', 'TechMainPort', 'TechMainPass', 'TechMainStreamID',
        'TechBackupIP', 'TechBackupPort', 'TechBackupPass', 'TechBackupStreamID',
        'TechSrtListenerIP', 'TechSrtListenerPort', 'TechSrtListenerPass', 'TechSrtListenerStreamID', 
        'TechBrtListenerIP', 'TechBrtListenerPort', 'TechBrtListenerPass', 'TechBrtListenerStreamID',
        'TechA1', 'TechA2', 'TechA3', 'TechA4', 'TechA5', 'TechA6',
        'TechE2EDato1', 'TechUtcStart', 'TechUtcSlut',
        'TechE2EDato2', 'TechUtcStart2', 'TechUtcSlut2',
        'TechMcrTitel', 'TechMcrTlf', 'TechMcrEmail',
        'TechKontakt1Titel', 'TechKontakt1Tlf', 'TechKontakt1Email',
        'TechKontakt2Titel', 'TechKontakt2Tlf', 'TechKontakt2Email', 'TechYderligere'
    ];
    
    for (let id of textFields) {
        const el = document.getElementById(id);
        if (el) el.value = '';
    }
    
    document.getElementById('TechSrtListener').checked = false;
    document.getElementById('TechBrtListener').checked = false;
    document.getElementById('TechE2ETest').checked = false;
    
    toggleTechListeners();
    calcE2ETime();
    opdaterTechLinks(); // Rydder også de genererede links i bunden
}
function rydE2ERaekke(nr) {
    const felter = (nr === 1)
        ? ['TechE2EDato1', 'TechUtcStart', 'TechUtcSlut']
        : ['TechE2EDato2', 'TechUtcStart2', 'TechUtcSlut2'];

    felter.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });

    calcE2ETime();
}

// -----------------------------------------------------------

async function loadProgrammer(silent = false) {
    if (!silent) {
        document.getElementById('loader').style.display = 'block';
        document.getElementById('programTable').style.display = 'none';
        document.getElementById('ingenResultater').style.display = 'none';
    }
    
    try {
        const getUrl = scriptURL + "?action=getdata" + (aktuelBruger ? "&user=" + encodeURIComponent(aktuelBruger) : "");
        const response = await fetch(getUrl);
        const jsonData = await response.json();
        
        let raaProgrammer = jsonData.programmer || [];
        
        alleProgrammerGlobal = raaProgrammer.map(p => {
            if (p["Dato"]) {
                const d = new Date(p["Dato"]);
                if (!isNaN(d.getTime())) {
                    p["NormDato"] = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, '0') + "-" + String(d.getDate()).padStart(2, '0');
                } else { p["NormDato"] = p["Dato"]; }
            } else { p["NormDato"] = ""; }
            return p;
        });

        const dropdowns = jsonData.dropdowns || {};

        for (const [feltNavn, muligheder] of Object.entries(dropdowns)) {
            if (feltNavn === 'Signal til' || feltNavn === 'Sling') {
                const signalDropdown = document.getElementById('signalDropdown');
                if (signalDropdown) {
                    signalDropdown.innerHTML = '';
                    muligheder.forEach(mulighed => {
                        const div = document.createElement('div');
                        div.className = 'multi-select-option';
                        
                        const cb = document.createElement('input');
                        cb.type = 'checkbox';
                        cb.value = mulighed;
                        cb.id = 'sig-' + mulighed.replace(/\s+/g, '-');
                        cb.onchange = updateSignalHeader;
                        
                        const lbl = document.createElement('label');
                        lbl.htmlFor = cb.id;
                        lbl.textContent = mulighed;
                        
                        div.appendChild(cb);
                        div.appendChild(lbl);
                        signalDropdown.appendChild(div);
                    });
                }
            } else if (feltNavn !== 'Produktionsplan' && feltNavn !== 'P-plan' && feltNavn !== 'Teknisk info') {
                const datalistElement = document.getElementById('liste-' + feltNavn);
                if (datalistElement) {
                    datalistElement.innerHTML = ''; 
                    muligheder.forEach(mulighed => {
                        const option = document.createElement('option');
                        option.value = mulighed;
                        datalistElement.appendChild(option);
                    });
                }
            }
        }

        alleProgrammerGlobal.sort((a, b) => {
            const datoA = a["NormDato"] || "";
            const datoB = b["NormDato"] || "";
            if (datoA !== datoB) return datoA.localeCompare(datoB);
            const tidA = a["Tid"] || "23:59";
            const tidB = b["Tid"] || "23:59";
            return tidA.localeCompare(tidB);
        });

        // -----------------------------------------------------------------
        // Her kalder vi MCR-vagterne og fodrer dem direkte til din nye popup
        // -----------------------------------------------------------------
        kendteBrugereGlobal = jsonData.brugereNavne || [];
        aftalteVagterGlobal = jsonData.aftalteVagter || {};
        sendteVagtplanerGlobal = jsonData.sendteVagtplaner || [];        
        renderMcrVagter(jsonData.mcrVagter);

        if (jsonData.brugerNotifMode === "all" || jsonData.brugerNotifMode === "mine" || jsonData.brugerNotifMode === "none") {
            const profilEl = document.getElementById('profileModal');
            const profilAaben = (profilEl && profilEl.style.display === 'flex');
            if (!profilAaben) {
                aktuelNotifMode = jsonData.brugerNotifMode;
                aktuelNotifikation = (aktuelNotifMode === "all");
                localStorage.setItem('sportlive_notif_mode', aktuelNotifMode);
                localStorage.setItem('sportlive_notif', aktuelNotifikation ? "true" : "false");
            }
        }

        opdaterFiltreUI();
        opdaterVisning();
        opdaterTechDatalists();

        if (!silent) {
            document.getElementById('loader').style.display = 'none';
        }

    } catch (error) {
        console.error('Fejl ved indlæsning:', error);
        if (!silent) {
            document.getElementById('loader').textContent = "Der opstod en fejl under indlæsning af programmer.";
            document.getElementById('loader').style.display = 'block';
        }
    }
}

function filtrerAar(aar) {
    visKunIdag = false; 
    valgtAar = aar;
    const aktueltAar = aktuelDato.getFullYear();
    if (aar === aktueltAar) valgtMaaned = aktuelDato.getMonth();
    else valgtMaaned = 0; 
    opdaterFiltreUI();
    opdaterVisning();
    document.querySelector('.table-container').scrollTop = 0;
}

function filtrerMaaned(maanedIndex) {
    visKunIdag = false; 
    valgtMaaned = maanedIndex;
    opdaterFiltreUI();
    opdaterVisning();
    document.querySelector('.table-container').scrollTop = 0;
}

function filtrerIdag() {
    visKunIdag = !visKunIdag; 
    opdaterFiltreUI();
    opdaterVisning();
    document.querySelector('.table-container').scrollTop = 0;
}

function toggleMineVagter() {
    visKunMineVagter = !visKunMineVagter;
    opdaterFiltreUI();
    opdaterVisning();
    const container = document.querySelector('.table-container');
    if (container) container.scrollTop = 0;
}

function harBrugerVagtPaaProgram(program) {
    const brugerNavn = String(aktueltNavn || '').trim().toLowerCase();
    if (!brugerNavn) return false;

    const vagtFelter = ['Producer', 'Kommentator', 'Reporter'];
    return vagtFelter.some(felt => {
        const raaTekst = String(program[felt] || '').trim();
        if (!raaTekst || raaTekst === '-') return false;

        return raaTekst.split(/[,\/&+]/).some(del => {
            const renDel = del.replace(/\(.*?\)/g, '').trim().toLowerCase();
            return renDel === brugerNavn;
        });
    });
}

function handterSogning() {
    const input = document.getElementById('searchInput').value.trim();
    const clearBtn = document.getElementById('clearSearchBtn');
    clearBtn.style.display = input.length > 0 ? 'block' : 'none';
    opdaterVisning();
    const container = document.querySelector('.table-container');
    if (container) container.scrollTop = 0;
}

function rydSogning() {
    const input = document.getElementById('searchInput');
    input.value = '';
    document.getElementById('clearSearchBtn').style.display = 'none';
    opdaterVisning();
    const container = document.querySelector('.table-container');
    if (container) container.scrollTop = 0;
}

function opdaterVisning() {
    const searchTerm = document.getElementById('searchInput').value.toLowerCase().trim();
    const kategoriFilter = document.getElementById('typeFilter').value;
    
    const sysDato = new Date();
    const idagsDatoStr = sysDato.getFullYear() + "-" + String(sysDato.getMonth() + 1).padStart(2, '0') + "-" + String(sysDato.getDate()).padStart(2, '0');

    aktuelleProgrammerVist = alleProgrammerGlobal.filter(program => {
        const normDato = program["NormDato"] || "";
        if (!normDato) return false;
        
        if (visKunIdag) {
            if (normDato !== idagsDatoStr) return false;
        } else {
            const parts = normDato.split('-');
            const pAar = parseInt(parts[0], 10);
            const pMaaned = parseInt(parts[1], 10) - 1; 
            
            if (pAar !== valgtAar) return false;
            if (valgtMaaned !== -1 && pMaaned !== valgtMaaned) return false;
        }
        
        const kanalNavn = String(program["Kanal"] || '');
        const unitNavn = String(program["Unit"] || '');
        
        if (kategoriFilter === 'fremtidige' && normDato < idagsDatoStr) return false;
        if (kategoriFilter === 'sportlive' && kanalNavn !== 'SPORT LIVE' && kanalNavn !== 'Optagelse') return false;
        if (kategoriFilter === 'ekstern' && (kanalNavn === 'SPORT LIVE' || kanalNavn === 'Optagelse')) return false;
        
        if (kategoriFilter === 'ob') {
            const obFilterArr = ["MINITECH", "NOWTEK OB1", "NOWTEK OB2", "OB 7", "OB 9", "OB 7+9", "SAM OB", "OB"];
            if (!obFilterArr.includes(unitNavn.toUpperCase())) return false;
        }

        if (kategoriFilter === 'tbc' && (!program["TBC"] || String(program["TBC"]).toUpperCase() !== 'X')) return false;
        if (kategoriFilter === 'bemanding' && !skalViseAdvarsel(program)) return false;
        
        if (visKunMineVagter && !harBrugerVagtPaaProgram(program)) return false;

        if (searchTerm !== '') {
            const alleFelterTekst = Object.values(program).map(v => String(v)).join(' ').toLowerCase();
            if (!alleFelterTekst.includes(searchTerm)) { return false; }
        }
        return true;
    });
    
    const countEl = document.getElementById('programCountText');
    if (countEl) {
        countEl.innerHTML = `Viser <b>${aktuelleProgrammerVist.length}</b> programmer`;
    }
    
    // Opbyg virtuelle rækker for tilknyttede End-2-end tests (uden at påvirke programtæller eller PDF-eksport)
    const e2eRaekker = [];
    const obFilterListe = ["MINITECH", "NOWTEK OB1", "NOWTEK OB2", "OB 7", "OB 9", "OB 7+9", "SAM OB", "OB"];

    if (!visKunMineVagter && kategoriFilter !== 'tbc' && kategoriFilter !== 'bemanding') {
        alleProgrammerGlobal.forEach(program => {
            const kanalNavn = String(program["Kanal"] || '');
            const unitNavn = String(program["Unit"] || '');

            if (kategoriFilter === 'sportlive' && kanalNavn !== 'SPORT LIVE' && kanalNavn !== 'Optagelse') return;
            if (kategoriFilter === 'ekstern' && (kanalNavn === 'SPORT LIVE' || kanalNavn === 'Optagelse')) return;
            if (kategoriFilter === 'ob' && !obFilterListe.includes(unitNavn.toUpperCase())) return;

            const start1 = normaliserKlokkeslaet(program["UTC start"]);
            const slut1 = normaliserKlokkeslaet(program["UTC slut"]);
            const dato1 = normaliserDatoStr(program["E2E 1 dato"]) || (start1 ? (program["NormDato"] || '') : '');

            const start2 = normaliserKlokkeslaet(program["UTC start 2"]);
            const slut2 = normaliserKlokkeslaet(program["UTC slut 2"]);
            const dato2 = normaliserDatoStr(program["E2E 2 dato"]);

            [
                { dato: dato1, utcStart: start1, utcSlut: slut1 },
                { dato: dato2, utcStart: start2, utcSlut: slut2 }
            ].forEach(test => {
                if (!test.dato || !test.utcStart) return;

                const dkStart = konverterUtcTilDanskDatoTid(test.dato, test.utcStart);
                if (!dkStart) return;

                if (visKunIdag) {
                    if (dkStart.dato !== idagsDatoStr) return;
                } else {
                    const parts = dkStart.dato.split('-');
                    const eAar = parseInt(parts[0], 10);
                    const eMaaned = parseInt(parts[1], 10) - 1;
                    if (eAar !== valgtAar) return;
                    if (valgtMaaned !== -1 && eMaaned !== valgtMaaned) return;
                }

                if (kategoriFilter === 'fremtidige' && dkStart.dato < idagsDatoStr) return;

                let dkTidsrum = `Kl. ${dkStart.tid.replace(':', '.')}`;
                let utcTidsrum = `${test.utcStart} UTC`;
                if (test.utcSlut) {
                    const dkSlut = konverterUtcTilDanskDatoTid(test.dato, test.utcSlut);
                    if (dkSlut) dkTidsrum += ` - ${dkSlut.tid.replace(':', '.')}`;
                    utcTidsrum = `${test.utcStart} - ${test.utcSlut} UTC`;
                }
                const tooltip = `End-2-end test: ${dkTidsrum} dansk tid (${utcTidsrum})`;

                if (searchTerm !== '') {
                    const sogeTekst = [
                        program["Sportsgren"] || '',
                        program["Programtitel"] || '',
                        program["Kanal"] || '',
                        program["Lokation"] || '',
                        'end-2-end test',
                        'mcr',
                        dkStart.dato,
                        dkStart.tid
                    ].join(' ').toLowerCase();
                    if (!sogeTekst.includes(searchTerm)) return;
                }

                e2eRaekker.push({
                    _erE2ETest: true,
                    _parentRowId: program.RowId,
                    _e2eTooltip: tooltip,
                    "NormDato": dkStart.dato,
                    "Ugedag": dkStart.ugedag,
                    "Tid": dkStart.tid,
                    "TX": "",
                    "Kanal": "End-2-end test",
                    "Sportsgren": program["Sportsgren"] || "",
                    "Programtitel": program["Programtitel"] || "",
                    "TBC": "",
                    "Kommentator": "",
                    "Unit": "MCR"
                });
            });
        });
    }

    const raekkerTilTabel = [...aktuelleProgrammerVist, ...e2eRaekker].sort((a, b) => {
        const datoA = a["NormDato"] || "";
        const datoB = b["NormDato"] || "";
        if (datoA !== datoB) return datoA.localeCompare(datoB);
        const tidA = normaliserKlokkeslaet(a["Tid"]) || "23:59";
        const tidB = normaliserKlokkeslaet(b["Tid"]) || "23:59";
        if (tidA !== tidB) return tidA.localeCompare(tidB);
        if (Boolean(a._erE2ETest) !== Boolean(b._erE2ETest)) return a._erE2ETest ? -1 : 1;
        return 0;
    });

    tegnTabel(raekkerTilTabel);
}

// --- HJÆLPEFUNKTIONER TIL NOTER (2 LINJER + "SE MERE" OG TEGNTÆLLER) ---
function escapeNoteHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function formaterNoteUdsnit(raaTekst, maxTegn = null) {
    const tekst = String(raaTekst || '');
    if (tekst === '') return '';

    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const urlSpans = [];
    let match;
    while ((match = urlRegex.exec(tekst)) !== null) {
        urlSpans.push({ start: match.index, end: match.index + match[0].length, url: match[0] });
    }

    let graense = (maxTegn === null) ? tekst.length : Math.min(maxTegn, tekst.length);

    if (maxTegn !== null && graense < tekst.length) {
        const midtIUrl = urlSpans.some(sp => sp.start < graense && graense < sp.end);
        if (!midtIUrl) {
            let wsIdx = -1;
            for (let i = graense; i >= 0; i--) {
                if (/\s/.test(tekst[i])) {
                    wsIdx = i;
                    break;
                }
            }
            if (wsIdx > 0) {
                graense = wsIdx;
            }
        }
    }

    const udsnit = (maxTegn === null)
        ? tekst
        : tekst.slice(0, graense).replace(/[\s,.;:\-]+$/, '');

    const effLen = udsnit.length;
    if (effLen === 0) return '';

    let html = '';
    let pos = 0;
    for (const sp of urlSpans) {
        if (sp.start >= effLen) break;
        if (sp.start > pos) {
            html += escapeNoteHtml(udsnit.slice(pos, sp.start)).replace(/\r?\n/g, '<br>');
        }
        const synligUrl = udsnit.slice(sp.start, Math.min(sp.end, effLen));
        html += `<a href="${escapeNoteHtml(sp.url)}" target="_blank" rel="noopener" class="noter-url-link" style="color: #0056b3; text-decoration: underline; word-break: break-all;">${escapeNoteHtml(synligUrl)}</a>`;
        pos = Math.min(sp.end, effLen);
    }
    if (pos < effLen) {
        html += escapeNoteHtml(udsnit.slice(pos, effLen)).replace(/\r?\n/g, '<br>');
    }
    return html;
}

function tilpasNoterIDetaljeRaekke(trDetail, bevarUdvidet = false) {
    if (!trDetail) return;
    const noterBodyEl = trDetail.querySelector('.noter-body');
    if (!noterBodyEl) return;

    const raaNote = String(noterBodyEl._rawNote || '');
    if (!raaNote || raaNote.trim() === '' || raaNote.trim() === '-') return;

    if (bevarUdvidet && noterBodyEl._erFoldetUd) return;

    noterBodyEl._erFoldetUd = false;
    noterBodyEl.classList.remove('is-collapsed');
    noterBodyEl.innerHTML = formaterNoteUdsnit(raaNote);

    const compStyle = window.getComputedStyle(noterBodyEl);
    const fontSize = parseFloat(compStyle.fontSize) || 14;
    const lineHeightPx = parseFloat(compStyle.lineHeight) || (fontSize * 1.4);
    const tilladteLinjer = noterBodyEl._harPremiereLinje ? 1 : 2;
    const maxHojde = Math.ceil(lineHeightPx * (tilladteLinjer + 0.35));

    if (noterBodyEl.scrollHeight <= maxHojde) {
        return;
    }

    const seMereSuffix = '... <a href="#" class="noter-se-mere" onclick="foldNoteUd(event, this)">Se mere</a>';
    let lav = 1;
    let hoj = raaNote.length;
    let bedste = 0;

    while (lav <= hoj) {
        const mid = Math.floor((lav + hoj) / 2);
        const udsnitHtml = formaterNoteUdsnit(raaNote, mid);
        noterBodyEl.innerHTML = udsnitHtml ? (udsnitHtml + seMereSuffix) : '<a href="#" class="noter-se-mere" onclick="foldNoteUd(event, this)">Se mere</a>';

        if (noterBodyEl.scrollHeight <= maxHojde) {
            bedste = mid;
            lav = mid + 1;
        } else {
            hoj = mid - 1;
        }
    }

    const endeligtUdsnit = bedste > 0 ? formaterNoteUdsnit(raaNote, bedste) : '';
    noterBodyEl.innerHTML = endeligtUdsnit
        ? (endeligtUdsnit + seMereSuffix)
        : '<a href="#" class="noter-se-mere" onclick="foldNoteUd(event, this)">Se mere</a>';
    noterBodyEl.classList.add('is-collapsed');
}

function foldNoteUd(event, el) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    const noterBodyEl = el.classList && el.classList.contains('noter-body') ? el : el.closest('.noter-body');
    if (!noterBodyEl || noterBodyEl._erFoldetUd) return;

    noterBodyEl.innerHTML = formaterNoteUdsnit(noterBodyEl._rawNote);
    noterBodyEl.classList.remove('is-collapsed');
    noterBodyEl._erFoldetUd = true;

    const trDetail = noterBodyEl.closest('.detail-row');
    if (trDetail) {
        setTimeout(() => {
            const container = document.querySelector('.table-container');
            if (!container) return;
            const detailRect = trDetail.getBoundingClientRect();
            const containerRect = container.getBoundingClientRect();
            if (detailRect.bottom > containerRect.bottom) {
                container.scrollBy({
                    top: (detailRect.bottom - containerRect.bottom) + 15,
                    behavior: 'smooth'
                });
            }
        }, 30);
    }
}

function opdaterNoterTaeller() {
    const noterEl = document.getElementById('Noter');
    const countEl = document.getElementById('noterCharCount');
    if (!noterEl || !countEl) return;

    const antal = noterEl.value.length;
    if (antal === 0) {
        countEl.textContent = '';
        countEl.classList.remove('limit-exceeded');
        noterEl.classList.remove('input-limit-exceeded');
        return;
    }

    countEl.textContent = `${antal} / ${MAX_NOTER_LAENGDE} anslag`;
    const overskredet = antal > MAX_NOTER_LAENGDE;
    countEl.classList.toggle('limit-exceeded', overskredet);
    noterEl.classList.toggle('input-limit-exceeded', overskredet);
}

window.addEventListener('resize', () => {
    document.querySelectorAll('.detail-row').forEach(row => {
        if (row.style.display === 'table-row') {
            tilpasNoterIDetaljeRaekke(row, true);
        }
    });
});

function toggleDetails(btn) {
    const trMain = btn.closest('tr');
    const trDetail = trMain.nextElementSibling;
    
    const isOpening = (trDetail.style.display === 'none' || trDetail.style.display === '');

    document.querySelectorAll('.detail-row').forEach(row => {
        row.style.display = 'none';
        const prev = row.previousElementSibling;
        if (prev) {
            const toggleBtn = prev.querySelector('.toggle-btn');
            if (toggleBtn) toggleBtn.textContent = '▼';
        }
    });
    
    if (isOpening) {
        trDetail.style.display = 'table-row';
        btn.textContent = '▲'; 
        tilpasNoterIDetaljeRaekke(trDetail);
        
        setTimeout(() => {
            const container = document.querySelector('.table-container');
            const detailRect = trDetail.getBoundingClientRect();
            const containerRect = container.getBoundingClientRect();
            
            if (detailRect.bottom > containerRect.bottom) {
                container.scrollBy({
                    top: (detailRect.bottom - containerRect.bottom) + 15,
                    behavior: 'smooth'
                });
            }
        }, 50);
    }
}

function toggleDetailsFromRow(event, row) {
    if (event.target.tagName === 'BUTTON' || event.target.closest('button')) return;
    
    const trDetail = row.nextElementSibling;
    const isOpening = (trDetail.style.display === 'none' || trDetail.style.display === '');

    document.querySelectorAll('.detail-row').forEach(detailRow => {
        detailRow.style.display = 'none';
        const prev = detailRow.previousElementSibling;
        if (prev) {
            const toggleBtn = prev.querySelector('.toggle-btn');
            if (toggleBtn) toggleBtn.textContent = '▼';
        }
    });

    if (isOpening) {
        trDetail.style.display = 'table-row';
        const btn = row.querySelector('.toggle-btn');
        if (btn) btn.textContent = '▲';
        tilpasNoterIDetaljeRaekke(trDetail);
        
        setTimeout(() => {
            const container = document.querySelector('.table-container');
            const detailRect = trDetail.getBoundingClientRect();
            const containerRect = container.getBoundingClientRect();
            
            if (detailRect.bottom > containerRect.bottom) {
                container.scrollBy({
                    top: (detailRect.bottom - containerRect.bottom) + 15,
                    behavior: 'smooth'
                });
            }
        }, 50);
    }
}

async function forsogLukModal() {
    if (hentFormularState() !== formInitialState) {
        const bekræft = await visCustomDialog("Er du sikker på, at du vil afslutte uden at gemme?\n\nEventuelle ugemte indtastninger vil gå tabt.", "confirm");
        if (bekræft) { closeModal(); }
    } else {
        closeModal();
    }
}

function hentTechFormularState() {
    const data = {};
    const textFields = [
        'TechFormat', 'TechRX', 'TechMainIP', 'TechMainPort', 'TechMainPass', 'TechMainStreamID',
        'TechBackupIP', 'TechBackupPort', 'TechBackupPass', 'TechBackupStreamID',
        'TechSrtListenerIP', 'TechSrtListenerPort', 'TechSrtListenerPass', 'TechSrtListenerStreamID', 
        'TechBrtListenerIP', 'TechBrtListenerPort', 'TechBrtListenerPass', 'TechBrtListenerStreamID',
        'TechA1', 'TechA2', 'TechA3', 'TechA4', 'TechA5', 'TechA6',
        'TechE2EDato1', 'TechUtcStart', 'TechUtcSlut',
        'TechE2EDato2', 'TechUtcStart2', 'TechUtcSlut2',
        'TechMcrTitel', 'TechMcrTlf', 'TechMcrEmail',
        'TechKontakt1Titel', 'TechKontakt1Tlf', 'TechKontakt1Email',
        'TechKontakt2Titel', 'TechKontakt2Tlf', 'TechKontakt2Email', 'TechYderligere'
    ];
    for (let id of textFields) {
        const el = document.getElementById(id);
        if (el) data[id] = el.value;
    }
    data['TechSrtListener'] = document.getElementById('TechSrtListener').checked;
    data['TechBrtListener'] = document.getElementById('TechBrtListener').checked;
    data['TechE2ETest'] = document.getElementById('TechE2ETest').checked;
    return JSON.stringify(data);
}

function kopierTekst(elementId, btnElement) {
    const el = document.getElementById(elementId);
    if (!el || !el.value) return;
    navigator.clipboard.writeText(el.value).then(() => {
        const originalHtml = btnElement.innerHTML;
        btnElement.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" stroke="#28a745" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
        setTimeout(() => { btnElement.innerHTML = originalHtml; }, 1500);
    }).catch(err => console.error("Kopiering fejlede:", err));
}

function toggleTechListeners() {
    const srtBox = document.getElementById('TechSrtListener');
    const srtGroup = document.getElementById('TechSrtListenerGroup');
    srtGroup.style.display = srtBox.checked ? 'grid' : 'none';

    const brtBox = document.getElementById('TechBrtListener');
    const brtGroup = document.getElementById('TechBrtListenerGroup');
    brtGroup.style.display = brtBox.checked ? 'grid' : 'none';
    
    const e2eBox = document.getElementById('TechE2ETest');
    const e2eGroup = document.getElementById('TechE2ETestGroup');
    if (e2eGroup) e2eGroup.style.display = e2eBox.checked ? 'grid' : 'none';
}

function calcE2ETime() {
    const rowId = document.getElementById('TechRowId').value;
    const program = alleProgrammerGlobal.find(p => String(p.RowId) === String(rowId));
    const fallbackDato = (program && program.NormDato) ? program.NormDato : new Date().toISOString().split('T')[0];

    const flagSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 37 28" width="16" height="12" style="vertical-align: middle; margin-right: 5px; border-radius: 2px; box-shadow: 0 0 1px rgba(0,0,0,0.4); position: relative; top: -2px;"><rect width="37" height="28" fill="#c8102e"/><rect x="12" y="0" width="4" height="28" fill="#fff"/><rect x="0" y="12" width="37" height="4" fill="#fff"/></svg>`;

    const testLinjer = [
        { datoId: 'TechE2EDato1', startId: 'TechUtcStart', slutId: 'TechUtcSlut', cetStartId: 'TechCetStart', cetSlutId: 'TechCetSlut' },
        { datoId: 'TechE2EDato2', startId: 'TechUtcStart2', slutId: 'TechUtcSlut2', cetStartId: 'TechCetStart2', cetSlutId: 'TechCetSlut2' }
    ];

    testLinjer.forEach(linje => {
        const raaDato = document.getElementById(linje.datoId)?.value || fallbackDato;
        let tzTestDate = new Date(`${raaDato}T12:00:00Z`);
        if (isNaN(tzTestDate.getTime())) {
            tzTestDate = new Date(`${fallbackDato}T12:00:00Z`);
        }
        const formatter = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Copenhagen', timeZoneName: 'short' });
        const tzPart = formatter.formatToParts(tzTestDate).find(p => p.type === 'timeZoneName');
        const isSummertime = tzPart && (tzPart.value.includes('+2') || tzPart.value.includes('CEST') || tzPart.value.includes('GMT+2'));
        const offset = isSummertime ? 2 : 1;
        const tzNavn = isSummertime ? "CEST" : "CET";

        [
            { inputId: linje.startId, outputId: linje.cetStartId, label: 'start' },
            { inputId: linje.slutId, outputId: linje.cetSlutId, label: 'slut' }
        ].forEach(felt => {
            const utcVal = document.getElementById(felt.inputId)?.value || '';
            const cetDiv = document.getElementById(felt.outputId);
            if (!cetDiv) return;

            if (!utcVal) {
                cetDiv.innerHTML = "";
                return;
            }

            let [t, m] = utcVal.split(':').map(Number);
            t = (t + offset) % 24;
            cetDiv.innerHTML = `${flagSvg} ${tzNavn} ${felt.label}: ${String(t).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        });
    });
}

async function aabenTechModal(event, rowId) {
    event.preventDefault();
    if (brugerRolle !== "Admin" && brugerRolle !== "Superadmin") {
        await visCustomDialog("Du har ikke tilladelse til at udføre denne handling.", "alert");
        return;
    }
    
    document.getElementById('TechRowId').value = rowId;
    const program = alleProgrammerGlobal.find(p => String(p.RowId) === String(rowId));
    
    if (!program) return;

    const programTitleForModal = program["Programtitel"] ? program["Programtitel"] : "Ukendt program";
    document.getElementById('techModalTitle').textContent = `Teknisk info | ${programTitleForModal}`;

    document.getElementById('TechFormat').value = program["Format"] || '';
    document.getElementById('TechRX').value = program["RX"] || '';
    
    document.getElementById('TechMainIP').value = program["MAIN SRT IP"] || '';
    document.getElementById('TechMainPort').value = program["MAIN SRT Port"] || '';
    document.getElementById('TechMainPass').value = program["MAIN Passphrase"] || '';
    document.getElementById('TechMainStreamID').value = program["MAIN Stream ID"] || '';
    
    document.getElementById('TechBackupIP').value = program["BACKUP SRT IP"] || '';
    document.getElementById('TechBackupPort').value = program["BACKUP SRT Port"] || '';
    document.getElementById('TechBackupPass').value = program["BACKUP Passphrase"] || '';
    document.getElementById('TechBackupStreamID').value = program["BACKUP Stream ID"] || '';
    
    document.getElementById('TechSrtListener').checked = (program["SRT Listener"] === "X");
    document.getElementById('TechSrtListenerIP').value = program["SRT Listener IP"] || '';
    document.getElementById('TechSrtListenerPort').value = program["SRT Listener Port"] || '';
    document.getElementById('TechSrtListenerPass').value = program["SRT Listener Passphrase"] || '';
    document.getElementById('TechSrtListenerStreamID').value = program["SRT Listener Stream ID"] || '';
    
    document.getElementById('TechBrtListener').checked = (program["BRT Listener"] === "X");
    document.getElementById('TechBrtListenerIP').value = program["BRT Listener IP"] || '';
    document.getElementById('TechBrtListenerPort').value = program["BRT Listener Port"] || '';
    document.getElementById('TechBrtListenerPass').value = program["BRT Listener Passphrase"] || '';
    document.getElementById('TechBrtListenerStreamID').value = program["BRT Listener Stream ID"] || '';
    
    for(let i=1; i<=6; i++) {
        document.getElementById('TechA'+i).value = program["A"+i] || '';
    }
    
    const e2eStart1 = normaliserKlokkeslaet(program["UTC start"]);
    const e2eSlut1 = normaliserKlokkeslaet(program["UTC slut"]);
    const e2eDato1 = normaliserDatoStr(program["E2E 1 dato"]) || ((e2eStart1 || e2eSlut1) ? (program["NormDato"] || '') : '');

    const e2eStart2 = normaliserKlokkeslaet(program["UTC start 2"]);
    const e2eSlut2 = normaliserKlokkeslaet(program["UTC slut 2"]);
    const e2eDato2 = normaliserDatoStr(program["E2E 2 dato"]);

    document.getElementById('TechE2EDato1').value = e2eDato1;
    document.getElementById('TechUtcStart').value = e2eStart1;
    document.getElementById('TechUtcSlut').value = e2eSlut1;

    document.getElementById('TechE2EDato2').value = e2eDato2;
    document.getElementById('TechUtcStart2').value = e2eStart2;
    document.getElementById('TechUtcSlut2').value = e2eSlut2;

    const harE2EData = Boolean(e2eDato1 || e2eStart1 || e2eSlut1 || e2eDato2 || e2eStart2 || e2eSlut2);
    document.getElementById('TechE2ETest').checked = harE2EData;
    
    toggleTechListeners(); 
    calcE2ETime(); 
    
    document.getElementById('TechMcrTitel').value = program["MCR titel"] || '';
    document.getElementById('TechMcrTlf').value = program["MCR telefon"] || '';
    document.getElementById('TechMcrEmail').value = program["MCR e-mail"] || '';
    
    document.getElementById('TechKontakt1Titel').value = program["Kontakt 1 titel"] || '';
    document.getElementById('TechKontakt1Tlf').value = program["Kontakt 1 telefon"] || '';
    document.getElementById('TechKontakt1Email').value = program["Kontakt 1 e-mail"] || '';
    
    document.getElementById('TechKontakt2Titel').value = program["Kontakt 2 titel"] || '';
    document.getElementById('TechKontakt2Tlf').value = program["Kontakt 2 telefon"] || '';
    document.getElementById('TechKontakt2Email').value = program["Kontakt 2 e-mail"] || '';
    
    document.getElementById('TechYderligere').value = program["Yderligere info"] || '';
    opdaterTechLinks();
    
    techFormInitialState = hentTechFormularState();

    const hasData = (program["MAIN SRT IP"] || program["Format"] || harE2EData || program["MCR telefon"]);
    const submitBtn = document.getElementById('btnTechSubmit');
    submitBtn.textContent = hasData ? "Opdater teknisk info" : "Gem teknisk info";

    const btnSaetInd = document.getElementById('btnSaetIndTech');
    if (kopieretTechOpsaetning) {
        btnSaetInd.disabled = false;
        btnSaetInd.style.opacity = '1';
    } else {
        btnSaetInd.disabled = true;
        btnSaetInd.style.opacity = '0.5';
    }
    
    document.getElementById('techModal').style.display = "block";
    
    document.getElementById('techModal').scrollTop = 0;
}

async function forsogLukTechModal() {
    if (hentTechFormularState() !== techFormInitialState) {
        const bekræft = await visCustomDialog("Er du sikker på, at du vil afslutte uden at gemme?\n\nEventuelle ugemte indtastninger vil gå tabt.", "confirm");
        if (bekræft) { document.getElementById('techModal').style.display = "none"; }
    } else {
        document.getElementById('techModal').style.display = "none";
    }
}

async function gemTechInfo() {
    if (hentTechFormularState() === techFormInitialState) {
        document.getElementById('techModal').style.display = "none";
        return;
    }

    const rowId = document.getElementById('TechRowId').value;
    if (!rowId) return;

    const e2eAktiv = document.getElementById('TechE2ETest').checked;
    const e2eDato1 = document.getElementById('TechE2EDato1').value;
    const e2eStart1 = document.getElementById('TechUtcStart').value;
    const e2eSlut1 = document.getElementById('TechUtcSlut').value;
    const e2eDato2 = document.getElementById('TechE2EDato2').value;
    const e2eStart2 = document.getElementById('TechUtcStart2').value;
    const e2eSlut2 = document.getElementById('TechUtcSlut2').value;

    if (e2eAktiv) {
        if ((e2eDato1 || e2eStart1 || e2eSlut1) && (!e2eDato1 || !e2eStart1)) {
            await visCustomDialog("Udfyld venligst både dato og UTC/GMT start på den første End-2-End test (eller ryd felterne).", "alert");
            return;
        }
        if ((e2eDato2 || e2eStart2 || e2eSlut2) && (!e2eDato2 || !e2eStart2)) {
            await visCustomDialog("Udfyld venligst både dato og UTC/GMT start på den anden End-2-End test (eller ryd felterne).", "alert");
            return;
        }
    }

    const submitBtn = document.getElementById('btnTechSubmit');
    const originalText = submitBtn.textContent;
    submitBtn.textContent = "Gemmer...";
    submitBtn.disabled = true;

    const techPayload = {
        action: "update",
        RowId: rowId,
        "Format": document.getElementById('TechFormat').value,
        "RX": document.getElementById('TechRX').value,
        "MAIN SRT IP": document.getElementById('TechMainIP').value,
        "MAIN SRT Port": document.getElementById('TechMainPort').value,
        "MAIN Passphrase": document.getElementById('TechMainPass').value,
        "MAIN Stream ID": document.getElementById('TechMainStreamID').value,
        "BACKUP SRT IP": document.getElementById('TechBackupIP').value,
        "BACKUP SRT Port": document.getElementById('TechBackupPort').value,
        "BACKUP Passphrase": document.getElementById('TechBackupPass').value,
        "BACKUP Stream ID": document.getElementById('TechBackupStreamID').value,
        "SRT Listener": document.getElementById('TechSrtListener').checked ? "X" : "",
        "SRT Listener IP": document.getElementById('TechSrtListenerIP').value,
        "SRT Listener Port": document.getElementById('TechSrtListenerPort').value,
        "SRT Listener Passphrase": document.getElementById('TechSrtListenerPass').value,
        "SRT Listener Stream ID": document.getElementById('TechSrtListenerStreamID').value,
        "BRT Listener": document.getElementById('TechBrtListener').checked ? "X" : "",
        "BRT Listener IP": document.getElementById('TechBrtListenerIP').value,
        "BRT Listener Port": document.getElementById('TechBrtListenerPort').value,
        "BRT Listener Passphrase": document.getElementById('TechBrtListenerPass').value,
        "BRT Listener Stream ID": document.getElementById('TechBrtListenerStreamID').value,
        "A1": document.getElementById('TechA1').value,
        "A2": document.getElementById('TechA2').value,
        "A3": document.getElementById('TechA3').value,
        "A4": document.getElementById('TechA4').value,
        "A5": document.getElementById('TechA5').value,
        "A6": document.getElementById('TechA6').value,
        "E2E 1 dato": e2eAktiv ? e2eDato1 : "",
        "UTC start": e2eAktiv ? e2eStart1 : "",
        "UTC slut": e2eAktiv ? e2eSlut1 : "",
        "E2E 2 dato": e2eAktiv ? e2eDato2 : "",
        "UTC start 2": e2eAktiv ? e2eStart2 : "",
        "UTC slut 2": e2eAktiv ? e2eSlut2 : "",
        "MCR titel": document.getElementById('TechMcrTitel').value,
        "MCR telefon": document.getElementById('TechMcrTlf').value,
        "MCR e-mail": document.getElementById('TechMcrEmail').value,
        "Kontakt 1 titel": document.getElementById('TechKontakt1Titel').value,
        "Kontakt 1 telefon": document.getElementById('TechKontakt1Tlf').value,
        "Kontakt 1 e-mail": document.getElementById('TechKontakt1Email').value,
        "Kontakt 2 titel": document.getElementById('TechKontakt2Titel').value,
        "Kontakt 2 telefon": document.getElementById('TechKontakt2Tlf').value,
        "Kontakt 2 e-mail": document.getElementById('TechKontakt2Email').value,
        "Yderligere info": document.getElementById('TechYderligere').value
    };

    try {
        await fetch(scriptURL, {
            method: 'POST',
            body: JSON.stringify(techPayload),
            headers: { 'Content-Type': 'text/plain;charset=utf-8' }
        });
        
        const program = alleProgrammerGlobal.find(p => String(p.RowId) === String(rowId));
        if (program) {
            for (let key in techPayload) {
                if (key !== "action" && key !== "RowId") {
                    program[key] = techPayload[key];
                }
            }
            opdaterVisning(); 
        }

        document.getElementById('techModal').style.display = "none";
        
    } catch (error) {
        console.error('Fejl ved gemning af tech info:', error);
        await visCustomDialog("Der skete en fejl under gemning. Prøv igen.", 'alert');
    } finally {
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
    }
}



async function opretNytProgram() {
    if (brugerRolle !== "Admin" && brugerRolle !== "Superadmin") {
        await visCustomDialog("Du har ikke tilladelse til at udføre denne handling.", "alert");
        return;
    }

    document.getElementById('programForm').reset();
    document.getElementById('RowId').value = ""; 
    
    document.getElementById('group-Premieredato').style.display = 'none';
    document.getElementById('Premieredato').value = '';
    const txGroup = document.getElementById('group-TX');
    if (txGroup) txGroup.style.display = 'flex';
    if (document.getElementById('Sluttid')) document.getElementById('Sluttid').value = '';

    document.querySelectorAll('#signalDropdown input[type="checkbox"]').forEach(cb => cb.checked = false);
    updateSignalHeader();
    
    document.getElementById('modalTitle').textContent = "Tilføj nyt program";
    document.getElementById('submitBtn').textContent = "Gem program";
    
    if (valgtAar && !visKunIdag) {
        const defaultDate = new Date();
        defaultDate.setFullYear(valgtAar);
        document.getElementById('Dato').value = valgtAar + "-" + String(defaultDate.getMonth() + 1).padStart(2, '0') + "-" + String(defaultDate.getDate()).padStart(2, '0');
    } else if (visKunIdag) {
        const sysDato = new Date();
        document.getElementById('Dato').value = sysDato.getFullYear() + "-" + String(sysDato.getMonth() + 1).padStart(2, '0') + "-" + String(sysDato.getDate()).padStart(2, '0');
    }

    const notifWrap = document.getElementById('notifikationWrapper');
    if (notifWrap) notifWrap.style.display = 'inline-flex';
    const notifCheck = document.getElementById('SendNotifNyt');
    if (notifCheck) notifCheck.checked = true; 

    formInitialState = hentFormularState();
    pendingTechInfoForNewProgram = null;
    
    // Nulstil og sæt hukommelse for auto-sluttid
    lastAutoSluttidContext = {
        tid: document.getElementById('Tid').value.trim(),
        sportsgren: document.getElementById('Sportsgren').value.trim().toLowerCase(),
        titel: document.getElementById('Programtitel').value.trim().toLowerCase()
    };
    
    openModal();
}

function skalViseAdvarsel(program) {
    const normDato = program["NormDato"] || "";
    if (!normDato) return false;

    const sysDato = new Date();
    sysDato.setHours(0, 0, 0, 0);
    
    const pDato = new Date(normDato);
    pDato.setHours(0, 0, 0, 0);
    
    if (pDato < sysDato) return false;
    
    const startNaesteMaaned = new Date(sysDato.getFullYear(), sysDato.getMonth() + 1, 1);
    const slutNaesteMaaned = new Date(sysDato.getFullYear(), sysDato.getMonth() + 2, 0);
    slutNaesteMaaned.setHours(23, 59, 59, 999);
    
    if (pDato > slutNaesteMaaned) return false;
    
    // Hvis programmet ligger i næste måned, tjek at vi er maks 14 dage fra månedsskiftet
    if (pDato >= startNaesteMaaned) {
        const dageTilNaesteMaaned = (startNaesteMaaned - sysDato) / (1000 * 60 * 60 * 24);
        if (dageTilNaesteMaaned > 14) return false;
    }

    if (program["TBC"] && String(program["TBC"]).toUpperCase() === 'X') {
        return false;
    }

    const unit = String(program["Unit"] || "").trim();
    const kanal = String(program["Kanal"] || "").trim();
    const manglerKommentator = (!program["Kommentator"] || String(program["Kommentator"]).trim() === "");
    const manglerReporter = (!program["Reporter"] || String(program["Reporter"]).trim() === "");
    const manglerProducer = (!program["Producer"] || String(program["Producer"]).trim() === "");
    const manglerEkspert = (!program["Ekspert"] || String(program["Ekspert"]).trim() === "");

    const obUnitsArr = ["Minitech", "Nowtek OB1", "Nowtek OB2", "OB 7", "OB 9", "OB 7+9", "SAM OB", "OB"];
    const erOB = obUnitsArr.includes(unit);
    const unitLower = unit.toLowerCase();
    const unitUpper = unit.toUpperCase();

    if (kanal === "Optagelse" && unitLower.startsWith("studie")) {
        if (manglerProducer || manglerKommentator) return true;
    } else if (unitUpper === "EFP" || kanal === "Optagelse") {
        if (manglerProducer || (manglerKommentator && manglerReporter)) return true;
    } else if (erOB) {
        if (manglerKommentator || manglerProducer || manglerEkspert) return true;
    } else {
        if (manglerKommentator) return true;
    }

    return false;
}

async function redigerProgram(rowId) {
    if (brugerRolle !== "Admin" && brugerRolle !== "Superadmin") {
        await visCustomDialog("Du har ikke tilladelse til at udføre denne handling.", "alert");
        return;
    }

    const program = alleProgrammerGlobal.find(p => p.RowId === rowId);
    if (!program) return;

    document.getElementById('RowId').value = program.RowId;
    
    if (program["NormDato"]) { document.getElementById('Dato').value = program["NormDato"]; } 
    else { document.getElementById('Dato').value = ""; }
    
    if (program["Tid"]) {
        const t = new Date(program["Tid"]);
        if (!isNaN(t.getTime()) && String(program["Tid"]).includes('T')) {
            document.getElementById('Tid').value = String(t.getHours()).padStart(2, '0') + ":" + String(t.getMinutes()).padStart(2, '0');
        } else { document.getElementById('Tid').value = program["Tid"]; }
    } else { document.getElementById('Tid').value = ""; }

    if (program["TX"]) {
        const txDate = new Date(program["TX"]);
        if (!isNaN(txDate.getTime()) && String(program["TX"]).includes('T')) {
            document.getElementById('TX').value = String(txDate.getHours()).padStart(2, '0') + ":" + String(txDate.getMinutes()).padStart(2, '0');
        } else { document.getElementById('TX').value = String(program["TX"]).substring(0, 5); }
    } else { document.getElementById('TX').value = ""; }
    
    if (document.getElementById('Sluttid')) {
        document.getElementById('Sluttid').value = program["Sluttid"] || '';
    }

    document.getElementById('Kanal').value = program["Kanal"] || '';
    
    if (program["Kanal"] === 'Optagelse') {
        document.getElementById('group-Premieredato').style.display = 'flex';
        document.getElementById('Premieredato').value = program["Premieredato"] || '';
        const txGroup = document.getElementById('group-TX');
        if (txGroup) txGroup.style.display = 'none';
    } else {
        document.getElementById('group-Premieredato').style.display = 'none';
        document.getElementById('Premieredato').value = '';
        const txGroup = document.getElementById('group-TX');
        if (txGroup) txGroup.style.display = 'flex';
    }

    document.getElementById('Sportsgren').value = program["Sportsgren"] || '';
    document.getElementById('Programtitel').value = program["Programtitel"] || '';
    document.getElementById('Lokation').value = program["Lokation"] || '';
    document.getElementById('Unit').value = program["Unit"] || '';
    document.getElementById('Format').value = program["Format"] || '';
    document.getElementById('RX').value = program["RX"] || '';
    document.getElementById('P-plan').value = program["P-plan"] || program["Produktionsplan"] || '';
    
    const gemtSignal = program["Signal til"] || program["Sling"] || '';
    const signalArray = gemtSignal.split(',').map(s => s.trim());
    document.querySelectorAll('#signalDropdown input[type="checkbox"]').forEach(cb => {
        cb.checked = signalArray.includes(cb.value);
    });
    updateSignalHeader();

    document.getElementById('Producer').value = program["Producer"] || '';
    document.getElementById('Kommentator').value = program["Kommentator"] || '';
    document.getElementById('Ekspert').value = program["Ekspert"] || '';
    document.getElementById('Reporter').value = program["Reporter"] || '';

    document.getElementById('Noter').value = program["Link / Noter"] || '';
    document.getElementById('TBC').checked = (program["TBC"] && String(program["TBC"]).toUpperCase() === 'X');

    document.getElementById('modalTitle').textContent = "Rediger program";
    document.getElementById('submitBtn').textContent = "Opdater program";

    const notifWrap = document.getElementById('notifikationWrapper');
    if (notifWrap) notifWrap.style.display = 'none';

    formInitialState = hentFormularState();
    pendingTechInfoForNewProgram = null;
    
    // Sæt hukommelse for auto-sluttid med programmets oprindelige værdier
    lastAutoSluttidContext = {
        tid: document.getElementById('Tid').value.trim(),
        sportsgren: document.getElementById('Sportsgren').value.trim().toLowerCase(),
        titel: document.getElementById('Programtitel').value.trim().toLowerCase()
    };

    openModal();
}

async function kopierProgram(rowId) {
    if (brugerRolle !== "Admin" && brugerRolle !== "Superadmin") {
        await visCustomDialog("Du har ikke tilladelse til at udføre denne handling.", "alert");
        return;
    }

    const program = alleProgrammerGlobal.find(p => p.RowId === rowId);
    if (!program) return;

    document.getElementById('RowId').value = "";
    
    if (program["NormDato"]) { document.getElementById('Dato').value = program["NormDato"]; } 
    else { document.getElementById('Dato').value = ""; }
    
    if (program["Tid"]) {
        const t = new Date(program["Tid"]);
        if (!isNaN(t.getTime()) && String(program["Tid"]).includes('T')) {
            document.getElementById('Tid').value = String(t.getHours()).padStart(2, '0') + ":" + String(t.getMinutes()).padStart(2, '0');
        } else { document.getElementById('Tid').value = program["Tid"]; }
    } else { document.getElementById('Tid').value = ""; }

    if (program["TX"]) {
        const txDate = new Date(program["TX"]);
        if (!isNaN(txDate.getTime()) && String(program["TX"]).includes('T')) {
            document.getElementById('TX').value = String(txDate.getHours()).padStart(2, '0') + ":" + String(txDate.getMinutes()).padStart(2, '0');
        } else { document.getElementById('TX').value = String(program["TX"]).substring(0, 5); }
    } else { document.getElementById('TX').value = ""; }

    if (document.getElementById('Sluttid')) {
        document.getElementById('Sluttid').value = program["Sluttid"] || '';
    }

    document.getElementById('Kanal').value = program["Kanal"] || '';
    
    if (program["Kanal"] === 'Optagelse') {
        document.getElementById('group-Premieredato').style.display = 'flex';
        document.getElementById('Premieredato').value = program["Premieredato"] || '';
        const txGroup = document.getElementById('group-TX');
        if (txGroup) txGroup.style.display = 'none';
    } else {
        document.getElementById('group-Premieredato').style.display = 'none';
        document.getElementById('Premieredato').value = '';
        const txGroup = document.getElementById('group-TX');
        if (txGroup) txGroup.style.display = 'flex';
    }

    document.getElementById('Sportsgren').value = program["Sportsgren"] || '';
    document.getElementById('Programtitel').value = program["Programtitel"] || '';
    document.getElementById('Lokation').value = program["Lokation"] || '';
    document.getElementById('Unit').value = program["Unit"] || '';
    document.getElementById('Format').value = program["Format"] || '';
    document.getElementById('RX').value = program["RX"] || '';
    document.getElementById('P-plan').value = program["P-plan"] || program["Produktionsplan"] || '';
    
    const gemtSignal = program["Signal til"] || program["Sling"] || '';
    const signalArray = gemtSignal.split(',').map(s => s.trim());
    document.querySelectorAll('#signalDropdown input[type="checkbox"]').forEach(cb => {
        cb.checked = signalArray.includes(cb.value);
    });
    updateSignalHeader();

    // Personale kopieres ikke med over på det nye program
    document.getElementById('Producer').value = '';
    document.getElementById('Kommentator').value = '';
    document.getElementById('Ekspert').value = '';
    document.getElementById('Reporter').value = '';

    document.getElementById('Noter').value = program["Link / Noter"] || '';
    document.getElementById('TBC').checked = (program["TBC"] && String(program["TBC"]).toUpperCase() === 'X');

    // End-2-end tests kopieres ikke med over på det nye program
    pendingTechInfoForNewProgram = {
        "MAIN SRT IP": program["MAIN SRT IP"] || "",
        "MAIN SRT Port": program["MAIN SRT Port"] || "",
        "MAIN Passphrase": program["MAIN Passphrase"] || "",
        "MAIN Stream ID": program["MAIN Stream ID"] || "",
        "BACKUP SRT IP": program["BACKUP SRT IP"] || "",
        "BACKUP SRT Port": program["BACKUP SRT Port"] || "",
        "BACKUP Passphrase": program["BACKUP Passphrase"] || "",
        "BACKUP Stream ID": program["BACKUP Stream ID"] || "",
        "SRT Listener": program["SRT Listener"] || "",
        "SRT Listener IP": program["SRT Listener IP"] || "",
        "SRT Listener Port": program["SRT Listener Port"] || "",
        "SRT Listener Passphrase": program["SRT Listener Passphrase"] || "",
        "SRT Listener Stream ID": program["SRT Listener Stream ID"] || "",
        "BRT Listener": program["BRT Listener"] || "",
        "BRT Listener IP": program["BRT Listener IP"] || "",
        "BRT Listener Port": program["BRT Listener Port"] || "",
        "BRT Listener Passphrase": program["BRT Listener Passphrase"] || "",
        "BRT Listener Stream ID": program["BRT Listener Stream ID"] || "",
        "A1": program["A1"] || "",
        "A2": program["A2"] || "",
        "A3": program["A3"] || "",
        "A4": program["A4"] || "",
        "A5": program["A5"] || "",
        "A6": program["A6"] || "",
        "E2E 1 dato": "",
        "UTC start": "",
        "UTC slut": "",
        "E2E 2 dato": "",
        "UTC start 2": "",
        "UTC slut 2": "",
        "MCR telefon": program["MCR telefon"] || "",
        "MCR e-mail": program["MCR e-mail"] || "",
        "MCR titel": program["MCR titel"] || "",
        "Kontakt 1 telefon": program["Kontakt 1 telefon"] || "",
        "Kontakt 1 e-mail": program["Kontakt 1 e-mail"] || "",
        "Kontakt 1 titel": program["Kontakt 1 titel"] || "",
        "Kontakt 2 telefon": program["Kontakt 2 telefon"] || "",
        "Kontakt 2 e-mail": program["Kontakt 2 e-mail"] || "",
        "Kontakt 2 titel": program["Kontakt 2 titel"] || "",
        "Yderligere info": program["Yderligere info"] || ""
    };

    document.getElementById('modalTitle').textContent = "Kopier program";
    document.getElementById('submitBtn').textContent = "Gem program";

    const notifWrap = document.getElementById('notifikationWrapper');
    if (notifWrap) notifWrap.style.display = 'inline-flex';
    const notifCheck = document.getElementById('SendNotifNyt');
    if (notifCheck) notifCheck.checked = true; 

    formInitialState = hentFormularState();
    
    // Sæt hukommelse for auto-sluttid
    lastAutoSluttidContext = {
        tid: document.getElementById('Tid').value.trim(),
        sportsgren: document.getElementById('Sportsgren').value.trim().toLowerCase(),
        titel: document.getElementById('Programtitel').value.trim().toLowerCase()
    };

    openModal();
}

async function bekraeftSlet(rowId) {
    if (brugerRolle !== "Admin" && brugerRolle !== "Superadmin") {
        await visCustomDialog("Du har ikke tilladelse til at udføre denne handling.", "alert");
        return;
    }

    const program = alleProgrammerGlobal.find(p => p.RowId === rowId);
    const titel = program ? program["Programtitel"] : "dette program";
    const bekræft = await visCustomDialog(`Er du sikker på, at du vil slette "${titel}"?\n\nDenne handling kan ikke fortrydes.`, "delete");
    if (bekræft) udfoerSletning(rowId);
}

async function udfoerSletning(rowId) {
    try {
        const rowBtn = document.querySelector(`button[onclick="redigerProgram(${rowId})"]`);
        if (rowBtn) {
            const trMain = rowBtn.closest('.main-row');
            if (trMain) {
                trMain.style.opacity = '0.3';
                if (trMain.nextElementSibling) trMain.nextElementSibling.style.opacity = '0.3';
            }
        }

        await fetch(scriptURL, {
            method: 'POST',
            body: JSON.stringify({ 
                action: "delete", 
                RowId: rowId,
                TriggerEmail: true,
                EmailSubject: "Program er slettet"
            }),
            headers: { 'Content-Type': 'text/plain;charset=utf-8' }
        });
        
        await loadProgrammer(true); 
    } catch (error) {
        console.error('Fejl ved sletning:', error);
        await visCustomDialog("Der skete en fejl under sletning. Prøv igen.", 'alert');
    }
}

function tegnTabel(programmer) {
    const table = document.getElementById('programTable');
    const ingenResultater = document.getElementById('ingenResultater');
    
    table.querySelectorAll('tbody').forEach(tb => tb.remove()); 

    if (programmer.length === 0) {
        table.style.display = 'none';
        ingenResultater.style.display = 'block';
        return;
    } else {
        table.style.display = 'table';
        ingenResultater.style.display = 'none';
    }

    // Vi definerer dags dato heroppe, så vi kan bruge den til overlap-tjekket
    const sysDato = new Date();
    const idagStr = sysDato.getFullYear() + "-" + String(sysDato.getMonth() + 1).padStart(2, '0') + "-" + String(sysDato.getDate()).padStart(2, '0');
    const dImorgen = new Date(sysDato);
    dImorgen.setDate(dImorgen.getDate() + 1);
    const imorgenStr = dImorgen.getFullYear() + "-" + String(dImorgen.getMonth() + 1).padStart(2, '0') + "-" + String(dImorgen.getDate()).padStart(2, '0');

   // --- OVERLAP BEREGNING START ---
    const OB_TRANSPORT_MARGIN_MIN = 60; // Minimum 1 times transport fra sluttid til næste start ved forskellige lokationer
    const alleObUnits = ["OB", "OB 7", "OB 9", "OB 7+9", "MINITECH", "NOWTEK OB1", "NOWTEK OB2", "SAM OB"];

    function parseToMinutes(tStr) {
        if (!tStr || tStr === '-' || String(tStr).trim() === '') return null;
        let str = String(tStr).trim();
        if (str.includes('T')) {
            str = new Date(str).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
        } else {
            str = str.substring(0, 5);
        }
        let parts = str.split(':');
        if (parts.length === 2) {
            let h = parseInt(parts[0], 10);
            let m = parseInt(parts[1], 10);
            if (!isNaN(h) && !isNaN(m)) return h * 60 + m;
        }
        return null;
    }

    function normaliserObLokation(lok) {
        return String(lok || '').trim().toLowerCase().replace(/\s+/g, ' ');
    }

    function erUkendtObLokation(normLok) {
        return (normLok === '' || normLok === '-' || normLok === 'tba' || normLok === 'tbc');
    }

    // Nulstil overlap-status og farve for alle programmer for en sikkerheds skyld
    programmer.forEach(p => {
        p._harOverlap = false;
        p._overlapType = ''; // Kan være 'red' eller 'yellow'
        p._yellowTbc = false;
        p._yellowLok = false;
        p._yellowTooltip = '';
    });

    // Grupper programmer pr. dato, så vi kun sammenligner programmer på samme dag (ignorer End-2-end tests)
    let byDate = {};
    programmer.forEach(p => {
        if (p._erE2ETest) return;
        const dato = p["NormDato"];
        if (!dato) return;
        if (!byDate[dato]) byDate[dato] = [];
        byDate[dato].push(p);
    });

    // Tjek for overlap på kryds og tværs internt på hver dato
    for (let dato in byDate) {
        // Udfør KUN overlap-tjekket, hvis datoen er i dag eller i fremtiden
        if (dato >= idagStr) {
            let dagensProg = byDate[dato];
            for (let i = 0; i < dagensProg.length; i++) {
                for (let j = i + 1; j < dagensProg.length; j++) {
                    let pA = dagensProg[i];
                    let pB = dagensProg[j];

                    // Starttid: Brug i første omgang TX, ellers Tid
                    let startA = parseToMinutes(pA["TX"] ? pA["TX"] : pA["Tid"]);
                    let slutA = parseToMinutes(pA["Sluttid"]);
                    let startB = parseToMinutes(pB["TX"] ? pB["TX"] : pB["Tid"]);
                    let slutB = parseToMinutes(pB["Sluttid"]);

                    if (startA !== null && slutA !== null && startB !== null && slutB !== null) {
                        // Tag højde for midnatkrydsning (f.eks. 23:00 - 01:00)
                        let calcSlutA = slutA < startA ? slutA + 24 * 60 : slutA;
                        let calcSlutB = slutB < startB ? slutB + 24 * 60 : slutB;

                        // Direkte tidsmæssigt overlap uden margin (til kanal og bokse)
                        let direkteOverlap = (startA < calcSlutB && startB < calcSlutA);

                        // Hent Kanal og Unit, og gør teksten stor for at undgå slåfejl
                        let kanalA = String(pA["Kanal"] || "").trim().toUpperCase();
                        let kanalB = String(pB["Kanal"] || "").trim().toUpperCase();
                        let unitA = String(pA["Unit"] || "").trim().toUpperCase();
                        let unitB = String(pB["Unit"] || "").trim().toUpperCase();

                        // SCENARIE 1: Direkte overlap, og begge er SPORT LIVE
                        let rule1 = direkteOverlap && (kanalA === "SPORT LIVE" && kanalB === "SPORT LIVE");

                        // SCENARIE 2: Direkte overlap på samme interne Unit (ignorer tomme units, "BOKS" samt OB-enheder)
                        let rule2 = direkteOverlap && (unitA !== "" && unitA !== "BOKS" && !alleObUnits.includes(unitA) && unitA === unitB);

                        // SCENARIE 3: Direkte overlap, og den ene er BOKS 1 og den anden er BOKS 3 (eller omvendt)
                        let rule3 = direkteOverlap && ((unitA === "BOKS 1" || unitA === "BOKS 3") && (unitB === "BOKS 1" || unitB === "BOKS 3"));

                        // SCENARIE 4: Egne OB-vogne (OB 7, OB 9 og OB 7+9) med 1 times transportmargin ved forskellige/ukendte lokationer
                        let delerOb7 = (unitA === "OB 7" || unitA === "OB 7+9") && (unitB === "OB 7" || unitB === "OB 7+9");
                        let delerOb9 = (unitA === "OB 9" || unitA === "OB 7+9") && (unitB === "OB 9" || unitB === "OB 7+9");
                        let delerEgenObVogn = (delerOb7 || delerOb9);

                        // Lægger 60 minutter oven i sluttidspunktet, så der kræves mindst 1 times transport til næste start
                        let obTidsOverlap = (startA < (calcSlutB + OB_TRANSPORT_MARGIN_MIN) && startB < (calcSlutA + OB_TRANSPORT_MARGIN_MIN));

                        let lokA = normaliserObLokation(pA["Lokation"]);
                        let lokB = normaliserObLokation(pB["Lokation"]);
                        let ukendtObLokation = (erUkendtObLokation(lokA) || erUkendtObLokation(lokB));
                        let identiskKendtLokation = (!ukendtObLokation && lokA === lokB);

                        let rule4 = (delerEgenObVogn && obTidsOverlap && !identiskKendtLokation);

                        let standardOverlap = (rule1 || rule2 || rule3);
                        let obOverlap = rule4;

                        // Hvis bare ét af scenarierne er opfyldt, er der et overlap
                        if (standardOverlap || obOverlap) {
                            pA._harOverlap = true;
                            pB._harOverlap = true;

                            // Tjekker om et (eller begge) af de to programmer er TBC
                            let pA_TBC = (pA["TBC"] && String(pA["TBC"]).toUpperCase() === 'X');
                            let pB_TBC = (pB["TBC"] && String(pB["TBC"]).toUpperCase() === 'X');
                            let harTbc = (pA_TBC || pB_TBC);

                            // Garanteret (rødt) overlap hvis en standardregel er opfyldt uden TBC,
                            // eller hvis OB-reglen er opfyldt uden TBC med to kendte, forskellige lokationer
                            let garanteretStandard = (standardOverlap && !harTbc);
                            let garanteretOb = (obOverlap && !harTbc && !ukendtObLokation);

                            if (garanteretStandard || garanteretOb) {
                                pA._overlapType = 'red';
                                pB._overlapType = 'red';
                            } else {
                                // Sæt farven til gul (muligt overlap), MEDMINDRE programmet allerede har en rød advarsel
                                if (pA._overlapType !== 'red') pA._overlapType = 'yellow';
                                if (pB._overlapType !== 'red') pB._overlapType = 'yellow';

                                if (harTbc) {
                                    pA._yellowTbc = true;
                                    pB._yellowTbc = true;
                                }
                                if (obOverlap && ukendtObLokation) {
                                    pA._yellowLok = true;
                                    pB._yellowLok = true;
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    programmer.forEach(p => {
        if (p._overlapType === 'yellow') {
            if (p._yellowTbc && p._yellowLok) {
                p._yellowTooltip = 'Dette program overlapper potentielt med et andet program på dagen (TBC / lokation TBA)!';
            } else if (p._yellowLok) {
                p._yellowTooltip = 'Dette program har et muligt OB-overlap med et andet program på dagen (lokation mangler/TBA)!';
            } else {
                p._yellowTooltip = 'Dette program overlapper potentielt med et andet program på dagen (TBC)!';
            }
        }
    });
    // --- OVERLAP BEREGNING SLUT ---

    let forrigeDatoFormat = '';
    let isLightBg = true;

    programmer.forEach(program => {
        const normDato = program["NormDato"] || "";
        let pDatoFormat = normDato;
        
        if (normDato) {
            const parts = normDato.split('-');
            if(parts.length === 3) {
                pDatoFormat = parts[2] + "/" + parts[1] + "/<span class='aarhundred'>" + parts[0].substring(0,2) + "</span>" + parts[0].substring(2,4);
            }
        }
        
        const erIdag = (normDato === idagStr);
        const erImorgen = (normDato === imorgenStr);
        
        let datoSkift = false;
        if (forrigeDatoFormat !== '' && forrigeDatoFormat !== pDatoFormat) {
            datoSkift = true;
            isLightBg = !isLightBg;
        }
        forrigeDatoFormat = pDatoFormat;

        const pUgedag = program["Ugedag"] || '';
        let pTid = String(program["Tid"] || '-');
        let pTX = String(program["TX"] || '-');
        let pSted = program["Lokation"] && String(program["Lokation"]).trim() !== '' ? String(program["Lokation"]).trim() : '-';
        let kanalNavn = String(program["Kanal"] || '');
        
        let pKomm = program["Kommentator"] && String(program["Kommentator"]).trim() !== '' ? String(program["Kommentator"]).trim() : '';
        if (kanalNavn === 'Optagelse' && String(program["Unit"]) === 'EFP') {
            if (pKomm === '' && program["Reporter"] && String(program["Reporter"]).trim() !== '') {
                pKomm = String(program["Reporter"]).trim();
            }
        }
        if (pKomm === '') pKomm = '-';
        
        if (pTid !== '-' && pTid.includes('T')) {
            const t = new Date(pTid);
            pTid = t.toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
        }
        
        if (pTX !== '-' && pTX.includes('T')) {
            const tTX = new Date(pTX);
            pTX = tTX.toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
        } else if (pTX !== '-') {
            pTX = String(pTX).substring(0, 5);
        }

        let badgeBg = '';
        let badgeFg = 'white';
        let mobileColor = '';

        if (kanalNavn === 'Feltet+') { badgeBg = '#ff0d99'; mobileColor = '#ff0d99'; }
        else if (kanalNavn === 'Bold+') { badgeBg = '#92d050'; badgeFg = 'black'; mobileColor = '#92d050'; }
        else if (kanalNavn === 'Ekstra Bladet+') { badgeBg = '#ff0000'; mobileColor = '#ff0000'; }
        else if (kanalNavn === 'Pay-Per-View') { badgeBg = '#175b30'; mobileColor = '#175b30'; }
        else if (kanalNavn === 'Optagelse') { badgeBg = '#000000'; mobileColor = '#000000'; }
        else if (kanalNavn === 'Pluto TV (DK)') { badgeBg = '#7030a0'; mobileColor = '#7030a0'; }
        else if (kanalNavn === 'Pluto TV (NO)') { badgeBg = '#3b201f'; mobileColor = '#3b201f'; }
        else if (kanalNavn === 'Pluto TV (SE)') { badgeBg = '#3b62d3'; mobileColor = '#3b62d3'; }
        else if (kanalNavn === 'Pluto TV (DE)') { badgeBg = '#fff80c'; badgeFg = 'black'; mobileColor = '#d0b800'; } 
        else if (kanalNavn === 'SPORT LIVE') { badgeBg = '#dc5e11'; mobileColor = '#dc5e11'; }
        else { badgeBg = '#e9ecef'; badgeFg = '#000000'; mobileColor = '#000000'; } 

        let kanalKort = kanalNavn;
        if (kanalNavn === 'Ekstra Bladet+') kanalKort = 'Ekstra Bladet';
        else if (kanalNavn === 'Pluto TV (DK)') kanalKort = 'Pluto (DK)';
        else if (kanalNavn === 'Pluto TV (NO)') kanalKort = 'Pluto (NO)';
        else if (kanalNavn === 'Pluto TV (SE)') kanalKort = 'Pluto (SE)';
        else if (kanalNavn === 'Pluto TV (DE)') kanalKort = 'Pluto (DE)';

        let kanalDisplay = kanalNavn !== '' ? `<span class="kanal-badge" style="background-color: ${badgeBg}; color: ${badgeFg}; --mobile-color: ${mobileColor};"><span class="kanal-desktop">${kanalNavn}</span><span class="kanal-mobile" style="display:none;">${kanalKort}</span></span>` : '';

        const noterTekst = String(program["Link / Noter"] || '');
        const harRigtigNote = (noterTekst.trim() !== '' && noterTekst.trim() !== '-');
        let harPremiereLinje = false;
        let premHtml = '';

        if (String(program["Kanal"]) === 'Optagelse' && program["Premieredato"]) {
            const premParts = String(program["Premieredato"]).split('-');
            if (premParts.length === 3) {
                harPremiereLinje = true;
                const premDatoFormat = premParts[2] + "/" + premParts[1] + "/" + premParts[0];
                premHtml = `<span style="color: #000000; font-weight: 500;">Programsat første gang ${premDatoFormat}.</span>`;
            }
        }

        let formateretNoter = '';
        if (harPremiereLinje && harRigtigNote) {
            formateretNoter = `<div style="margin-bottom: 4px;">${premHtml}</div><div class="noter-body">${formaterNoteUdsnit(noterTekst)}</div>`;
        } else if (harPremiereLinje) {
            formateretNoter = premHtml;
        } else if (harRigtigNote) {
            formateretNoter = `<div class="noter-body">${formaterNoteUdsnit(noterTekst)}</div>`;
        } else {
            formateretNoter = escapeNoteHtml(noterTekst);
        }

        let visProgramtitel = program["Programtitel"] ? String(program["Programtitel"]).trim() : '';
        if (program["TBC"] && String(program["TBC"]).toUpperCase() === 'X') {
            visProgramtitel += ' <span style="color: red; font-weight: bold;">TBC</span>';
        }
        
        const pSportsgren = program["Sportsgren"] ? String(program["Sportsgren"]).toUpperCase() : '';
        let sportsgrenHtml = pSportsgren ? `<div style="margin-bottom: 8px; color: #dd5f12;">${pSportsgren}</div>` : '';

        let pPlanTekst = String(program["P-plan"] || program["Produktionsplan"] || '-');
        let signalTekst = String(program["Signal til"] || program["Sling"] || '-');
        let signalStyling = signalTekst !== '-' ? 'color: red; font-weight: bold;' : '';
        
        let pPlanDisplay = '-';
        if (pPlanTekst !== '-' && pPlanTekst.trim() !== '') {
            let linkUrl = pPlanTekst.trim();
            if (!linkUrl.startsWith('http://') && !linkUrl.startsWith('https://')) linkUrl = 'https://' + linkUrl;
            pPlanDisplay = `<a href="${linkUrl}" target="_blank" style="color: #0056b3; font-weight: 500; text-decoration: none;">Klik her for at åbne</a>`;
        }

        let datoCelleStyle = '';
        let ugedagCelleStyle = '';
        if (erIdag) {
            datoCelleStyle = 'background-color: #a3d9b1; color: black; font-weight: bold;';
            ugedagCelleStyle = 'background-color: #a3d9b1; color: black; font-weight: bold;';
        } else if (erImorgen) {
            datoCelleStyle = 'background-color: #ffe58f; color: black; font-weight: bold;';
            ugedagCelleStyle = 'background-color: #ffe58f; color: black; font-weight: bold;';
        }

        let handlingsKnapper = `
            <button class="toggle-btn" onclick="toggleDetails(this)">▼</button>
            <button class="action-btn tech-btn" onclick="aabenTechModal(event, ${program.RowId})" title="Teknisk info"><svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><path d="M4 10a7.31 7.31 0 0 0 10 10Z"></path><path d="m9 15-1.5-1.5"></path><path d="M17 13a6 6 0 0 0-6-6"></path><path d="M21 9a10 10 0 0 0-10-10"></path></svg></button>
            <button class="action-btn rediger-btn" onclick="redigerProgram(${program.RowId})" title="Rediger program">Rediger</button>
            <button class="action-btn kopier-btn" onclick="kopierProgram(${program.RowId})" title="Kopier program">Kopier</button>
            <button class="action-btn slet-btn" onclick="bekraeftSlet(${program.RowId})" title="Slet program">✖</button>
        `;

        const tbody = document.createElement('tbody');
        tbody.className = 'program-block ' + (isLightBg ? 'bg-light' : 'bg-dark');

        if (datoSkift) {
            const trSep = document.createElement('tr');
            trSep.className = 'date-separator-row'; 
            trSep.innerHTML = `<td colspan="10" style="padding: 0; border: none;"><div style="height: 1px; background-color: rgba(0,0,0,0.3); width: 100%;"></div></td>`;
            tbody.appendChild(trSep);
        }

        if (program._erE2ETest) {
            const e2eTitleAttr = (program._e2eTooltip || '').replace(/"/g, '&quot;');
            const kanalDisplayE2E = `<span class="kanal-badge" title="${e2eTitleAttr}" style="background-color: #17a2b8; color: white; --mobile-color: #17a2b8;"><span class="kanal-desktop">End-2-end test</span><span class="kanal-mobile" style="display:none;">End-2-end</span></span>`;
            const handlingsKnapperE2E = `
                <button class="toggle-btn" disabled>▼</button>
                <button class="action-btn tech-btn" onclick="aabenTechModal(event, ${program._parentRowId})" title="Teknisk info"><svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><path d="M4 10a7.31 7.31 0 0 0 10 10Z"></path><path d="m9 15-1.5-1.5"></path><path d="M17 13a6 6 0 0 0-6-6"></path><path d="M21 9a10 10 0 0 0-10-10"></path></svg></button>
                <button class="action-btn rediger-btn" disabled>Rediger</button>
                <button class="action-btn kopier-btn" disabled>Kopier</button>
                <button class="action-btn slet-btn" disabled>✖</button>
            `;

           const trMainE2E = document.createElement('tr');
            trMainE2E.className = 'main-row e2e-row';
            trMainE2E.innerHTML = `
                <td style="${datoCelleStyle}">${pDatoFormat}</td>
                <td style="${ugedagCelleStyle}">${pUgedag}</td>
                <td style="white-space: nowrap;"><b title="${e2eTitleAttr}" style="cursor: help;">${pTid}</b></td>
                <td><b>-</b></td>
                <td>${kanalDisplayE2E}</td>
                <td><div class="mobile-sportsgren-wrapper">${program["Sportsgren"] || ''}</div></td>
                <td><div class="prog-title-wrapper">${visProgramtitel}</div></td>
                <td>-</td>
                <td>MCR</td>
                <td style="white-space: nowrap;">${handlingsKnapperE2E}</td>
            `;

            tbody.appendChild(trMainE2E);
            table.appendChild(tbody);
            return;
        }

        let visUnitRen = String(program["Unit"] || '');
        
        let visUnitKolonne = visUnitRen;
        if (visUnitKolonne.toUpperCase() === "NOWTEK OB1" || visUnitKolonne.toUpperCase() === "NOWTEK OB2") {
            visUnitKolonne = "NOWTEK";
        }
        
        let visUnitMedIkoner = visUnitKolonne;
        let hasAdvarsel = skalViseAdvarsel(program);
        let hasSignal = (signalTekst !== '-' && signalTekst.trim() !== '');

        if (hasAdvarsel || hasSignal) {
            let ikoner = '';
            if (hasAdvarsel) {
                ikoner += `<span style="display: inline-flex; align-items: center; justify-content: center; background-color: #dc3545; color: white; width: 16px; height: 16px; border-radius: 50%; font-size: 12px; font-weight: bold; cursor: help; flex-shrink: 0;" title="Mangler bemanding!">!</span>`;
            }
            if (hasSignal) {
                ikoner += `<span style="display: inline-flex; align-items: center; justify-content: center; background-color: #fdd932; color: black; width: 16px; height: 16px; border-radius: 50%; font-size: 12px; font-weight: bold; font-family: 'Times New Roman', Times, serif; font-style: italic; cursor: help; flex-shrink: 0;" title="Signal skal sendes til: ${signalTekst}">i</span>`;
            }
            visUnitMedIkoner = `<div style="display: flex; justify-content: space-between; align-items: center;"><span style="padding-right: 2px;">${visUnitKolonne}</span><div style="display: flex; gap: 3px; flex-shrink: 0;">${ikoner}</div></div>`;
        }

        let pFormat = program["Format"] ? String(program["Format"]).trim() : '';
        let pRX = program["RX"] ? String(program["RX"]).trim() : '';

        // -- EST. SENDETIDSRUM START --
        let sendetidsrumDisplay = '-';
        let pSluttidRaw = program["Sluttid"] ? String(program["Sluttid"]).trim() : '';
        let pSluttid = '';
        
        let slutMatch = pSluttidRaw.match(/(\d{1,2})\s*[:.]+\s*(\d{2})/);
        if (slutMatch) {
            pSluttid = String(slutMatch[1]).padStart(2, '0') + ':' + String(slutMatch[2]).padStart(2, '0');
        }

        let startTidBeregning = (pTX !== '-' && pTX !== '') ? pTX : (pTid !== '-' && pTid !== '' ? pTid : '');
        
        if (startTidBeregning !== '') {
            if (pSluttid !== '') {
                let [sh, sm] = startTidBeregning.split(':').map(Number);
                let [eh, em] = pSluttid.split(':').map(Number);
                
                if (!isNaN(sh) && !isNaN(sm) && !isNaN(eh) && !isNaN(em)) {
                    let startMins = sh * 60 + sm;
                    let endMins = eh * 60 + em;
                    if (endMins < startMins) endMins += 24 * 60; // Krydser midnat
                    
                    let diff = endMins - startMins;
                    let diffH = Math.floor(diff / 60);
                    let diffM = diff % 60;
                    
                    let varighedStr = "";
                    if (diffH > 0) varighedStr += diffH + (diffH === 1 ? " time " : " timer ");
                    if (diffM > 0) varighedStr += diffM + " min.";
                    varighedStr = varighedStr.trim();
                    if (varighedStr === "") varighedStr = "0 min.";
                    
                    sendetidsrumDisplay = `Kl. ${startTidBeregning.substring(0,5).replace(':', '.')} - ${pSluttid.substring(0,5).replace(':', '.')} (${varighedStr})`;
                } else {
                    sendetidsrumDisplay = `Kl. ${startTidBeregning.substring(0,5).replace(':', '.')} - ${pSluttid.substring(0,5).replace(':', '.')}`;
                }
            } else {
                sendetidsrumDisplay = `Kl. ${startTidBeregning.substring(0,5).replace(':', '.')} - (sluttid mangler)`;
            }
        }
        // -- EST. SENDETIDSRUM SLUT --

        const trMain = document.createElement('tr');
        trMain.className = 'main-row';
        trMain.onclick = function(e) { toggleDetailsFromRow(e, this); };
        
       // Lav HTML for den røde/gule firkant, HVIS programmet har et overlap
        let overlapHTML = '';
        if (program._harOverlap) {
            if (program._overlapType === 'yellow') {
                overlapHTML = `<span class="overlap-indicator-yellow" title="Potentielt overlap med et andet program på dagen!"></span>`;
            } else {
                overlapHTML = `<span class="overlap-indicator" title="Kritisk overlap med et andet program på dagen!"></span>`;
            }
        }
        
        trMain.innerHTML = `
            <td style="${datoCelleStyle}">${pDatoFormat}</td>
            <td style="${ugedagCelleStyle}">${pUgedag}</td>
            <td style="white-space: nowrap;"><b>${pTid}</b>${overlapHTML}</td>
            <td><b>${pTX}</b></td>
            <td>${kanalDisplay}</td>
            <td><div class="mobile-sportsgren-wrapper">${program["Sportsgren"] || ''}</div></td>
            <td><div class="prog-title-wrapper">${visProgramtitel}</div></td>
            <td>${pKomm}</td>
            <td>${visUnitMedIkoner}</td>
            <td style="white-space: nowrap;">${handlingsKnapper}</td>
        `;
        
        const producerLabel = String(program["Unit"] || '').trim().toUpperCase() === 'EFP' ? 'Fotograf:' : 'Producer:';

        const trDetail = document.createElement('tr');
        trDetail.className = 'detail-row';
        trDetail.innerHTML = `
            <td colspan="10">
                <div class="mobile-only-title">
                    ${sportsgrenHtml}
                    <div>${visProgramtitel}</div>
                </div>
                
                <div class="detail-container">
                    <div class="detail-card bemanding">
                        <h4>Personale</h4>
                        <div class="detail-list">
                            <div class="detail-list-item"><span class="detail-label">${producerLabel}</span> <span class="detail-value">${program["Producer"] || '-'}</span></div>
                            <div class="detail-list-item"><span class="detail-label">Kommentator/vært:</span> <span class="detail-value">${program["Kommentator"] || '-'}</span></div>
                            <div class="detail-list-item"><span class="detail-label">Ekspert/gæst:</span> <span class="detail-value">${program["Ekspert"] || '-'}</span></div>
                            <div class="detail-list-item"><span class="detail-label">Reporter:</span> <span class="detail-value">${program["Reporter"] || '-'}</span></div>
                        </div>
                    </div>
                    
                    <div class="detail-card teknik">
                        <h4>Tekniske specifikationer</h4>
                        <div class="detail-list">
                            <div class="detail-list-item"><span class="detail-label">Unit:</span> <span class="detail-value">${visUnitRen || '-'}</span></div>
                            <div class="detail-list-item"><span class="detail-label">Format:</span> <span class="detail-value">${pFormat || '-'}</span></div>
                            <div class="detail-list-item"><span class="detail-label">RX:</span> <span class="detail-value">${pRX || '-'}</span></div>
                            <div class="detail-list-item"><span class="detail-label">Signal skal sendes til:</span> <span class="detail-value" style="${signalStyling}">${signalTekst}</span></div>
                        </div>
                    </div>
                    
                    <div class="detail-card ekstra">
                        <h4>Ekstra information</h4>
                        <div class="detail-list">
                            <div class="detail-list-item"><span class="detail-label">Lokation:</span> <span class="detail-value">${pSted}</span></div>
                            <div class="detail-list-item"><span class="detail-label">Estimeret varighed:</span> <span class="detail-value">${sendetidsrumDisplay}</span></div>
                            <div class="detail-list-item"><span class="detail-label">Produktionsplan:</span> <span class="detail-value">${pPlanDisplay}</span></div>
                            <div class="detail-list-item"><span class="detail-label">Noter:</span> <div class="detail-value noter-value">${formateretNoter}</div></div>
                        </div>
                    </div>
                </div>
            </td>
        `;

        if (harRigtigNote) {
            const noterBodyEl = trDetail.querySelector('.noter-body');
            if (noterBodyEl) {
                noterBodyEl._rawNote = noterTekst;
                noterBodyEl._harPremiereLinje = harPremiereLinje;
                noterBodyEl._erFoldetUd = false;
                noterBodyEl.onclick = function(e) {
                    if (!this._erFoldetUd) {
                        if (e.target.closest('a.noter-url-link')) return;
                        foldNoteUd(e, this);
                    }
                };
            }
        }

        tbody.appendChild(trMain);
        tbody.appendChild(trDetail);
        table.appendChild(tbody);
    });
}

// --- VALIDERING OG SIKKERHEDSNET FOR PERSONALE-NAVNEFELTER ---
function erBogstavTegn(ch) {
    return Boolean(ch) && ch.toLowerCase() !== ch.toUpperCase();
}

function erStortBogstavTegn(ch) {
    return erBogstavTegn(ch) && ch === ch.toUpperCase();
}

function erPersonPladsholderEllerFeed(tekst) {
    const low = String(tekst || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (['-', 'n/a', 'tba', 'tbc', 'ingen'].includes(low)) return true;
    if (low.includes('fra feed') || low.includes('feed fra')) return true;
    return false;
}

function normaliserPersonPladsholder(tekst) {
    const ren = String(tekst || '').replace(/\s+/g, ' ').trim();
    const low = ren.toLowerCase();
    if (low === 'n/a') return 'N/A';
    if (low === 'tba') return 'TBA';
    if (low === 'tbc') return 'TBC';
    if (low === 'ingen') return 'Ingen';
    if (low === '-') return '-';
    return ren;
}

function erGyldigtNavneOrd(ord, erKantOrd) {
    if (!ord) return false;
    const tilladteMellemord = [
        'af', 'von', 'van', 'de', 'del', 'della', 'da', 'di', 'du',
        'la', 'le', 'ten', 'ter', 'den', 'der', 'al', 'el', 'bin', 'st', 'st.'
    ];
    if (!erKantOrd && tilladteMellemord.includes(ord.toLowerCase())) {
        return true;
    }

    // Tillad forbogstavs-initialer med punktum (f.eks. "C." i "Bjørn C. Lind" eller "J.R.")
    if (ord.endsWith('.')) {
        const initDele = ord.slice(0, -1).split('.');
        if (initDele.length >= 1 && initDele.every(d => Array.from(d).length === 1 && erStortBogstavTegn(d))) {
            return true;
        }
    }

    // Opdel sammensatte navne ved bindestreg eller apostrof (f.eks. "Anne-Marie", "O'Neill")
    const led = ord.split(/[-'’]/);
    if (led.some(l => l === '')) return false;

    for (const del of led) {
        const renDel = (del.endsWith('.') && Array.from(del).length >= 3) ? del.slice(0, -1) : del;
        const tegn = Array.from(renDel);
        if (tegn.length === 0) return false;
        if (!tegn.every(erBogstavTegn)) return false;
        if (!erStortBogstavTegn(tegn[0])) return false;

        // Afvis ord skrevet udelukkende med versaler på 3+ bogstaver (f.eks. "HVILLUM"), men tillad korte initialer som "P" eller "CJ"
        if (tegn.length >= 3 && tegn.every(erStortBogstavTegn)) return false;
    }

    return true;
}

function erGyldigtFuldtPersonnavn(navnRaa) {
    const ren = String(navnRaa || '').replace(/\s+/g, ' ').trim();
    if (!ren) return false;

    const ordListe = ren.split(' ');
    if (ordListe.length < 2) return false;

    // Mindst ét af ordene skal indeholde minimum 2 bogstaver (så f.eks. "A B" ikke godkendes)
    const harRigtigtNavneord = ordListe.some(w => Array.from(w).filter(erBogstavTegn).length >= 2);
    if (!harRigtigtNavneord) return false;

    for (let i = 0; i < ordListe.length; i++) {
        const erKantOrd = (i === 0 || i === ordListe.length - 1);
        if (!erGyldigtNavneOrd(ordListe[i], erKantOrd)) {
            return false;
        }
    }

    return true;
}

function findKendteNavneKandidater(raaDel, datalistValg) {
    const q = String(raaDel || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (!q) return [];

    const vaskKandidatPool = (liste) => {
        const set = new Set();
        const ud = [];
        (liste || []).forEach(item => {
            const v = String(item || '').replace(/\s+/g, ' ').trim();
            if (!v || erPersonPladsholderEllerFeed(v)) return;
            const k = v.toLowerCase();
            if (!set.has(k)) {
                set.add(k);
                ud.push(v);
            }
        });
        return ud;
    };

    const primPool = vaskKandidatPool(datalistValg);
    const ekstraPool = vaskKandidatPool([...primPool, ...(kendteBrugereGlobal || [])]);

    const sogIPool = (pool) => {
        // 1. Eksakt match på hele navnet uanset store/små bogstaver
        const eksakte = pool.filter(p => p.toLowerCase() === q);
        if (eksakte.length > 0) return eksakte;

        const qOrd = q.split(/[\s\-]+/).filter(Boolean);
        if (qOrd.length === 0) return [];

        // 2. Eksakt match på navneled (f.eks. "hvillum" eller "Hvillum" -> "Henrik Hvillum")
        const ordMatch = pool.filter(p => {
            const pOrd = p.toLowerCase().split(/[\s\-]+/).filter(Boolean).map(w => w.replace(/\.$/, ''));
            return qOrd.every(qw => pOrd.includes(qw.replace(/\.$/, '')));
        });
        if (ordMatch.length > 0) return ordMatch;

        // 3. Præfiks-match på navneled ved mindst 3 tegn (f.eks. "hvill" -> "Henrik Hvillum")
        if (q.length >= 3) {
            const prefMatch = pool.filter(p => {
                const pOrd = p.toLowerCase().split(/[\s\-]+/).filter(Boolean);
                return qOrd.every(qw => pOrd.some(pw => pw.startsWith(qw)));
            });
            if (prefMatch.length > 0) return prefMatch;
        }

        // 4. Delstrengsmatch på enkeltord ved mindst 4 tegn
        if (qOrd.length === 1 && q.length >= 4) {
            const subMatch = pool.filter(p => p.toLowerCase().includes(q));
            if (subMatch.length > 0) return subMatch;
        }

        return [];
    };

    const primResultat = sogIPool(primPool);
    if (primResultat.length > 0) return primResultat;
    return sogIPool(ekstraPool);
}

async function validerOgRensPersonaleFelter(valgtUnit) {
    const erEFP = String(valgtUnit || '').trim().toUpperCase() === 'EFP';
    const personaleFelter = [
        { id: 'Producer', label: erEFP ? 'Fotograf' : 'Producer' },
        { id: 'Kommentator', label: 'Kommentator/vært' },
        { id: 'Ekspert', label: 'Ekspert/gæst' },
        { id: 'Reporter', label: 'Reporter' }
    ];

    for (const felt of personaleFelter) {
        const inputEl = document.getElementById(felt.id);
        if (!inputEl) continue;

        const raaVal = inputEl.value.replace(/\s+/g, ' ').trim();
        if (raaVal === '') {
            inputEl.value = '';
            continue;
        }

        const datalist = document.getElementById('liste-' + felt.id);
        const gyldigeValg = datalist
            ? Array.from(datalist.options).map(opt => String(opt.value || '').replace(/\s+/g, ' ').trim()).filter(Boolean)
            : [];

        // Hvis hele feltets værdi allerede står ordret på dropdown-listen, godkendes den direkte
        if (gyldigeValg.includes(raaVal)) {
            inputEl.value = raaVal;
            continue;
        }
        const eksaktListeValg = gyldigeValg.find(v => v.toLowerCase() === raaVal.toLowerCase());
        if (eksaktListeValg && erPersonPladsholderEllerFeed(raaVal)) {
            inputEl.value = eksaktListeValg;
            continue;
        }
        if (erPersonPladsholderEllerFeed(raaVal)) {
            inputEl.value = normaliserPersonPladsholder(raaVal);
            continue;
        }

        // Fjern evt. hængende komma eller skråstreg i starten/slutningen og opdel flere personer ved komma eller skråstreg
        const trimmetSep = raaVal.replace(/^[,\/\s]+|[,\/\s]+$/g, '');
        if (trimmetSep === '') {
            await visCustomDialog(
                `Tjek venligst indtastningen i feltet "${felt.label}".\n\nIndtast et gyldigt navn (fornavn og efternavn med stort begyndelsesbogstav), eller lad feltet stå tomt.`,
                'alert'
            );
            inputEl.focus();
            return false;
        }

        const segmenter = trimmetSep.split(/([,\/])/);
        const rensedeDele = [];
        const separatorer = [];

        for (let s = 0; s < segmenter.length; s++) {
            const seg = segmenter[s].trim();
            if (seg === ',' || seg === '/') {
                if (rensedeDele.length > separatorer.length) {
                    separatorer.push(seg === '/' ? ' / ' : ', ');
                }
                continue;
            }
            if (seg === '') continue;

            // 1. Tjek om leddet står på dropdown-listen eller er en gyldig pladsholder ("N/A", "Engelsk fra feed" osv.)
            if (gyldigeValg.includes(seg)) {
                rensedeDele.push(seg);
                continue;
            }
            const eksaktDelFraListe = gyldigeValg.find(v => v.toLowerCase() === seg.toLowerCase());
            if (eksaktDelFraListe && erPersonPladsholderEllerFeed(seg)) {
                rensedeDele.push(eksaktDelFraListe);
                continue;
            }
            if (erPersonPladsholderEllerFeed(seg)) {
                rensedeDele.push(normaliserPersonPladsholder(seg));
                continue;
            }

            // 2. Fang hvis to personer er skrevet med "og", "&" eller "+" i stedet for komma
            if (/\s+(og|&|\+)\s+/i.test(seg)) {
                await visCustomDialog(
                    `Tjek venligst "${seg}" i feltet "${felt.label}".\n\nHvis du vil angive flere personer i samme felt, skal navnene adskilles med komma (f.eks. "Henrik Hvillum, Jesper Krone").`,
                    'alert'
                );
                inputEl.focus();
                return false;
            }

            // 3. Tjek om det er et gyldigt fuldt navn (fornavn + efternavn med stort begyndelsesbogstav)
            if (erGyldigtFuldtPersonnavn(seg)) {
                rensedeDele.push(seg);
                continue;
            }

            // 4. Ikke gyldigt format -> Tjek om det matcher en kendt person fra dropdown-listen (f.eks. "hvillum" -> "Henrik Hvillum")
            const kandidater = findKendteNavneKandidater(seg, gyldigeValg);

            if (kandidater.length === 1) {
                const forslag = kandidater[0];
                const brugForslag = await visCustomDialog(
                    `Du har skrevet "${seg}" i feltet "${felt.label}".\n\nMente du "${forslag}"?`,
                    'confirm',
                    'Ja, brug navnet',
                    'Nej, ret selv'
                );
                if (brugForslag) {
                    rensedeDele.push(forslag);
                    continue;
                } else {
                    inputEl.focus();
                    return false;
                }
            } else if (kandidater.length > 1) {
                const forslagListe = kandidater.slice(0, 6).map(k => `• ${k}`).join('\n');
                await visCustomDialog(
                    `"${seg}" i feltet "${felt.label}" er ikke et fuldt navn.\n\nMulige personer på listen:\n${forslagListe}\n\nVælg venligst det fulde navn fra listen, eller skriv både fornavn og efternavn med stort begyndelsesbogstav.`,
                    'alert'
                );
                inputEl.focus();
                return false;
            } else {
                await visCustomDialog(
                    `Tjek venligst "${seg}" i feltet "${felt.label}".\n\nDer skal stå mindst et fornavn og et efternavn, og begge skal starte med stort bogstav (f.eks. "Henrik Hvillum").`,
                    'alert'
                );
                inputEl.focus();
                return false;
            }
        }

        let samletVardi = '';
        for (let d = 0; d < rensedeDele.length; d++) {
            samletVardi += rensedeDele[d];
            if (d < rensedeDele.length - 1) {
                samletVardi += (separatorer[d] || ', ');
            }
        }
        inputEl.value = samletVardi;
    }

    return true;
}

async function gemProgram() {
    if (brugerRolle !== "Admin" && brugerRolle !== "Superadmin") {
        await visCustomDialog("Du har ikke tilladelse til at udføre denne handling.", "alert");
        return;
    }
    
    const valgtDato = document.getElementById('Dato').value;
    const valgtKanal = document.getElementById('Kanal').value;
    const valgtSportsgren = document.getElementById('Sportsgren').value;
    const valgtProgramtitel = document.getElementById('Programtitel').value;
    const valgtTid = document.getElementById('Tid').value;
    const valgtTX = document.getElementById('TX').value; 
    const valgtSluttid = document.getElementById('Sluttid') ? document.getElementById('Sluttid').value : "";
    const valgtUnit = document.getElementById('Unit').value; 
    const rowId = document.getElementById('RowId').value;
    const valgtPremieredato = document.getElementById('Premieredato') ? document.getElementById('Premieredato').value : "";

    if (valgtTX && valgtTid) {
        let [th, tm] = valgtTid.split(':').map(Number);
        let [txh, txm] = valgtTX.split(':').map(Number);
        let tidMins = th * 60 + tm;
        let txMins = txh * 60 + txm;
        
        // Undtagelse: Hvis TX ligger tæt på midnat og Tid er kort efter midnat (fx TX 23:45 og Tid 00:00)
        if (txMins > tidMins && (txMins - tidMins) < 12 * 60) {
            await visCustomDialog("Transmission (TX) kan ikke begynde senere end starttidspunktet for begivenheden.", 'alert');
            return;
        }
    }
    
    if (valgtSluttid && valgtTid) {
        let [sh, sm] = valgtTid.split(':').map(Number);
        let [eh, em] = valgtSluttid.split(':').map(Number);
        let startMins = sh * 60 + sm;
        let endMins = eh * 60 + em;
        
        // Hvis sluttid er mindre end starttid, krydser vi midnat (vi lægger 24 timer til)
        if (endMins < startMins) {
            endMins += 24 * 60;
        }
        
        // I stedet for blot at spærre, tjekker vi om programmet "udregnes" til at vare mere end f.eks. 16 timer. 
        // I så fald er der tale om en regulær slåfejl (f.eks. start 14:00, slut 12:00)
        if ((endMins - startMins) > 16 * 60) {
            await visCustomDialog("Den estimerede sluttid ser forkert ud. Tjek venligst klokkeslættene.", 'alert');
            return;
        }
    }

    if (valgtKanal === "Optagelse" && valgtPremieredato && valgtDato) {
        if (valgtPremieredato < valgtDato) {
            await visCustomDialog("Premieredato må ikke være tidligere end datoen for begivenheden.", 'alert');
            return;
        }
    }

    if (!valgtDato || !valgtKanal || !valgtUnit || !valgtSportsgren || !valgtProgramtitel) {
        await visCustomDialog("Du skal som minimum vælge en dato, kanal, unit og sportsgren samt indtaste en programtitel.\n\nHvis du ikke kender den specifikke OB-enhed eller boks, skal du blot vælge \"OB\" eller \"BOKS\" fra listen.", 'alert');
        return; 
    }

    const felterTilValidering = [
        { id: 'Kanal', label: 'Kanal' },
        { id: 'Sportsgren', label: 'Sportsgren' },
        { id: 'Unit', label: 'Unit' },
        { id: 'Format', label: 'Format' },
        { id: 'RX', label: 'RX' }
    ];

    for (let felt of felterTilValidering) {
        const inputVal = document.getElementById(felt.id).value;
        if (inputVal) {
            const datalist = document.getElementById('liste-' + felt.id);
            if (datalist) {
                const gyldigeValg = Array.from(datalist.options).map(opt => opt.value);
                if (!gyldigeValg.includes(inputVal)) {
                    await visCustomDialog(`"${inputVal}" er ikke tilladt i feltet "${felt.label}". Vælg venligst en gyldig mulighed fra listen.`, 'alert');
                    return; 
                }
            }
        }
    }

    // Tjek maksimumlængde på feltet Noter
    const noterInputEl = document.getElementById('Noter');
    if (noterInputEl) {
        const trimmetNoter = noterInputEl.value.trim();
        if (trimmetNoter.length > MAX_NOTER_LAENGDE) {
            await visCustomDialog(
                `Du kan højst tilføje en note på ${MAX_NOTER_LAENGDE} anslag (din tekst fylder aktuelt ${trimmetNoter.length} anslag).\n\nGå tilbage og forkort teksten, eller gem den i et eksternt dokument og indsæt et link i feltet Noter.`,
                'alert'
            );
            noterInputEl.focus();
            return;
        }
        noterInputEl.value = trimmetNoter;
        opdaterNoterTaeller();
    }

    // Tjek at udfyldte personfelter (Producer/Fotograf, Kommentator/vært, Ekspert/gæst, Reporter) indeholder gyldige fulde navne
    const personaleOk = await validerOgRensPersonaleFelter(valgtUnit);
    if (!personaleOk) return;

    // Sikkerhedsnet for EFP-reportager: Spørg om en indtastet kommentator/vært skal flyttes til Reporter
    const kommInputEl = document.getElementById('Kommentator');
    const repInputEl = document.getElementById('Reporter');
    const aktuelKommVal = kommInputEl ? kommInputEl.value.trim() : '';
    const aktuelRepVal = repInputEl ? repInputEl.value.trim() : '';

    if (
        String(valgtUnit || '').trim().toUpperCase() === 'EFP' &&
        String(valgtProgramtitel || '').toLowerCase().includes('reportage') &&
        aktuelKommVal !== '' &&
        !erPersonPladsholderEllerFeed(aktuelKommVal)
    ) {
        const eksisterendeProg = rowId
            ? alleProgrammerGlobal.find(p => String(p.RowId) === String(rowId))
            : null;
        const tidligereKomm = eksisterendeProg
            ? String(eksisterendeProg["Kommentator"] || '').replace(/\s+/g, ' ').trim()
            : '';
        const kommErNyEllerAendret = !eksisterendeProg || (aktuelKommVal.toLowerCase() !== tidligereKomm.toLowerCase());
        const harAlleredeReporter = (aktuelRepVal !== '' && !erPersonPladsholderEllerFeed(aktuelRepVal));

        if (kommErNyEllerAendret || !harAlleredeReporter) {
            const skiftTilReporter = await visCustomDialog(
                'Du har tilføjet en kommentator/vært, men dette program er en reportage.\n\nVil du ændre rollen til reporter?',
                'confirm',
                'Ja, ændr til reporter',
                'Nej, behold'
            );

            if (skiftTilReporter && kommInputEl && repInputEl) {
                if (!harAlleredeReporter) {
                    repInputEl.value = aktuelKommVal;
                } else {
                    const eksisterendeListe = aktuelRepVal.split(/[,\/]/).map(s => s.trim()).filter(Boolean);
                    const eksisterendeLower = eksisterendeListe.map(s => s.toLowerCase());
                    const nyeNavne = aktuelKommVal.split(/[,\/]/).map(s => s.trim()).filter(Boolean);
                    nyeNavne.forEach(n => {
                        if (!eksisterendeLower.includes(n.toLowerCase())) {
                            eksisterendeListe.push(n);
                            eksisterendeLower.push(n.toLowerCase());
                        }
                    });
                    repInputEl.value = eksisterendeListe.join(', ');
                }
                kommInputEl.value = '';
            }
        }
    }

    // Tjek om indtastet TX afviger fra den aftalte optaktsvarighed (kun for SPORT LIVE og kun når TX er udfyldt)
    if (valgtTX && valgtTid) {
        const aftaltOptakt = hentAftaltOptaktMinutter(valgtKanal, valgtSportsgren, valgtUnit, valgtProgramtitel);
        if (aftaltOptakt !== null) {
            const forventetTX = beregnForventetTX(valgtTid, aftaltOptakt);
            if (forventetTX && valgtTX.substring(0, 5) !== forventetTX) {
                const forvKlVisning = forventetTX.replace(':', '.');
                const bekraeftOptakt = await visCustomDialog(
                    `Du har indtastet en starttid (TX), som afviger fra den aftalte optakt på ${aftaltOptakt} minutter (kl. ${forvKlVisning}) for denne programtype.\n\nEr du sikker på, at du vil fortsætte?`,
                    'confirm'
                );
                if (!bekraeftOptakt) return;
            }
        }
    }

    const sysDato = new Date();
    const idagsDatoStr = sysDato.getFullYear() + "-" + String(sysDato.getMonth() + 1).padStart(2, '0') + "-" + String(sysDato.getDate()).padStart(2, '0');

    if (valgtDato < idagsDatoStr) {
        const confirmPast = await visCustomDialog("Du er i gang med at tilføje et program på en dato, som ligger i fortiden. Vil du fortsætte?", 'confirm');
        if (!confirmPast) return; 
    }

    if (valgtKanal === "SPORT LIVE" && valgtDato && valgtTid) {
        const collision = alleProgrammerGlobal.find(p => {
            if (rowId && String(p.RowId) === String(rowId)) return false;
            if (p.Kanal !== "SPORT LIVE") return false;

            const vTidFormatted = valgtTid.substring(0, 5);
            let pTidFormatted = "";
            if (p.Tid) {
                const t = new Date(p.Tid);
                if (!isNaN(t.getTime()) && String(p.Tid).includes('T')) {
                    pTidFormatted = String(t.getHours()).padStart(2, '0') + ":" + String(t.getMinutes()).padStart(2, '0');
                } else {
                    pTidFormatted = String(p.Tid).substring(0, 5);
                }
            }

            return (p.NormDato === valgtDato) && (pTidFormatted === vTidFormatted);
        });

        if (collision) {
            const confirmCollision = await visCustomDialog(`Der ligger allerede et program på SPORT LIVE på denne dato og tidspunkt:\n\n"${collision.Programtitel}"\n\nVil du gemme programmet alligevel?`, 'confirm');
            if (!confirmCollision) return; 
        }
    }

    const scrollContainer = document.querySelector('.table-container');
    const savedScrollPosition = scrollContainer ? scrollContainer.scrollTop : 0;
    
    const submitBtn = document.getElementById('submitBtn');
    const originalText = submitBtn.textContent;
    submitBtn.textContent = "Gemmer...";
    submitBtn.disabled = true;

    let beregnetUgedag = "";
    if (valgtDato) {
        const datoObjekt = new Date(valgtDato);
        const ugedage = ["S\u00f8ndag", "Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag", "L\u00f8rdag"];
        beregnetUgedag = ugedage[datoObjekt.getDay()];
    }

    const tbcStatus = document.getElementById('TBC').checked ? "X" : "";
    const valgteSignaler = Array.from(document.querySelectorAll('#signalDropdown input[type="checkbox"]:checked')).map(cb => cb.value).join(', ');

    let isNewProgram = !rowId;
    let sendNotificationNew = isNewProgram && document.getElementById('SendNotifNyt') && document.getElementById('SendNotifNyt').checked;
    
    let emailSubject = "Produktionsdatabasen er opdateret"; 
    let emailBodyContext = "";
    let triggerEmail = false;

    if (isNewProgram) {
        if (sendNotificationNew) {
            triggerEmail = true;
            emailSubject = "Nyt program er tilføjet";
            emailBodyContext = "nyt_program";
        }
    } else {
        const originalProgram = alleProgrammerGlobal.find(p => String(p.RowId) === String(rowId));
        if (originalProgram) {
            let changedDato = originalProgram["NormDato"] !== valgtDato;
            
            let origTidFormatted = "";
            if (originalProgram["Tid"]) {
                const t = new Date(originalProgram["Tid"]);
                if (!isNaN(t.getTime()) && String(originalProgram["Tid"]).includes('T')) {
                    origTidFormatted = String(t.getHours()).padStart(2, '0') + ":" + String(t.getMinutes()).padStart(2, '0');
                } else {
                    origTidFormatted = String(originalProgram["Tid"]).substring(0, 5);
                }
            }
            let changedTid = origTidFormatted !== valgtTid.substring(0,5);
            
            let changedLokation = (originalProgram["Lokation"] || "") !== document.getElementById('Lokation').value;
            let wasTBC = originalProgram["TBC"] && String(originalProgram["TBC"]).toUpperCase() === 'X';
            let isNowTBC = tbcStatus === "X";
            let tbcRemoved = wasTBC && !isNowTBC;

            if (changedDato && changedTid && changedLokation) {
                emailSubject = "Ændring af dato, tid og lokation";
                triggerEmail = true;
            } else if (changedDato && changedLokation) {
                emailSubject = "Ændring af dato og lokation";
                triggerEmail = true;
            } else if (changedTid && changedLokation) {
                emailSubject = "Ændring af tid og lokation";
                triggerEmail = true;
            } else if (changedDato && changedTid) {
                emailSubject = "Ændring af dato og tid";
                triggerEmail = true;
            } else if (changedDato) {
                emailSubject = "Ændring af dato";
                triggerEmail = true;
            } else if (changedTid) {
                emailSubject = "Ændring af tidspunkt";
                triggerEmail = true;
            } else if (changedLokation) {
                emailSubject = "Ændring af lokation";
                triggerEmail = true;
            } else if (tbcRemoved) {
                emailSubject = "Program er bekræftet";
                triggerEmail = true;
            }
        }
    }

    const nyProduktion = {
        "RowId": rowId, 
        "Dato": valgtDato,
        "Ugedag": beregnetUgedag,
        "Kanal": valgtKanal,
        "Premieredato": valgtPremieredato,
        "Sportsgren": valgtSportsgren,
        "Programtitel": valgtProgramtitel,
        "Lokation": document.getElementById('Lokation').value,
        "Tid": valgtTid,
        "Sluttid": valgtSluttid,
        "Unit": document.getElementById('Unit').value,
        "Format": document.getElementById('Format').value,
        "RX": document.getElementById('RX').value,
        "P-plan": document.getElementById('P-plan').value,
        "Sling": valgteSignaler, 
        "Signal til": valgteSignaler, 
        "Producer": document.getElementById('Producer').value,
        "Kommentator": document.getElementById('Kommentator').value,
        "Ekspert": document.getElementById('Ekspert').value,
        "Reporter": document.getElementById('Reporter').value,
        "Teknisk info": "", 
        "Link / Noter": document.getElementById('Noter').value,
        "TBC": tbcStatus,
        "TX": valgtTX,
        "TriggerEmail": triggerEmail,
        "EmailSubject": emailSubject,
        "EmailContext": emailBodyContext 
    };

    if (!rowId && pendingTechInfoForNewProgram) {
        Object.assign(nyProduktion, pendingTechInfoForNewProgram);
    }

    try {
        await fetch(scriptURL, {
            method: 'POST',
            body: JSON.stringify(nyProduktion),
            headers: { 'Content-Type': 'text/plain;charset=utf-8' }
        });
        
        closeModal();
        document.getElementById('programForm').reset();
        pendingTechInfoForNewProgram = null; 
        
        await loadProgrammer(true); 
        
        if (scrollContainer) {
            scrollContainer.scrollTop = savedScrollPosition;
        }
        
    } catch (error) {
        console.error('Fejl ved gemning:', error);
        await visCustomDialog("Der skete en fejl. Prøv igen.", 'alert');
    } finally {
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
    }
}

// -----------------------------------------------------------------
// MCR VAGTPLAN POPUP LOGIK
// -----------------------------------------------------------------
function aabenMcrModal() {
    document.getElementById('mcrModal').style.display = "flex";
    document.getElementById('mcrModalContent').scrollTop = 0;
}

function lukMcrModal() {
    document.getElementById('mcrModal').style.display = "none";
}

function renderMcrVagter(vagter) {
    const container = document.getElementById('mcrModalContent');
    
    if (!vagter || vagter.length === 0) {
        container.innerHTML = "<p style='font-size: 16px; color: #666;'>Ingen fremtidige MCR-vagter fundet.</p>";
        return;
    }

    let htmlString = "";
    let currentDato = "";
    
    const ugedage = ["Søndag", "Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag", "Lørdag"];
    const maaneder = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];

    vagter.forEach(vagt => {
        if (vagt.Dato !== currentDato) {
            let d = new Date(vagt.Dato);
            let danskDatoFormat = `${ugedage[d.getDay()]} d. ${d.getDate()}. ${maaneder[d.getMonth()]}`;
            
            htmlString += `<div style="${htmlString !== '' ? 'margin-top: 25px;' : ''} margin-bottom: 10px; font-size: 16px; font-weight: bold; color: #0056b3; border-bottom: 1px solid #ccc; padding-bottom: 5px; text-transform: uppercase;">${danskDatoFormat}</div>`;
            currentDato = vagt.Dato;
        }
        
        htmlString += `
        <div style="display: flex; justify-content: space-between; align-items: center; background: #f9f9f9; padding: 12px 16px; border-radius: 6px; margin-bottom: 8px; border-left: 4px solid #dc5e11; box-shadow: 0 1px 2px rgba(0,0,0,0.05);">
            <div style="font-weight: bold; font-size: 17px; color: #333;">${vagt.Navn}</div>
            <div style="font-size: 16px; color: #555; white-space: nowrap; font-weight: 500;">Kl. ${vagt.Start} - ${vagt.Slut}</div>
        </div>
        `;
    });

    container.innerHTML = htmlString;
}

// -----------------------------------------------------------------
// UDSENDELSE AF MÅNEDSVAGTPLAN TIL KOMMENTATORER/VÆRTER OG REPORTERE
// -----------------------------------------------------------------

async function downloadRapport() {
    if (brugerRolle !== "Superadmin" || visKunIdag || !valgtAar) return;

    const maanedNavne = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];
    const erAarsrapport = (valgtMaaned === -1);
    const periodeTekst = erAarsrapport ? `${valgtAar}` : `${maanedNavne[valgtMaaned]} ${valgtAar}`;

    const sysNu = new Date();
    const aktueltAarNu = sysNu.getFullYear();
    const aktuelMaanedNu = sysNu.getMonth();
    const idagStr = aktueltAarNu + "-" + String(aktuelMaanedNu + 1).padStart(2, '0') + "-" + String(sysNu.getDate()).padStart(2, '0');

    // Tjek om den valgte periode ligger i fortiden (til dynamisk popup-besked)
    const erFortid = erAarsrapport
        ? (valgtAar < aktueltAarNu)
        : ((valgtAar < aktueltAarNu) || (valgtAar === aktueltAarNu && valgtMaaned < aktuelMaanedNu));

    // Hent alle produktioner i den valgte måned eller det valgte år
    const periodeProgrammer = alleProgrammerGlobal.filter(p => {
        const normDato = p["NormDato"] || "";
        if (!normDato) return false;
        const parts = normDato.split('-');
        if (parts.length !== 3) return false;
        const pAar = parseInt(parts[0], 10);
        const pMaaned = parseInt(parts[1], 10) - 1;
        if (pAar !== valgtAar) return false;
        if (!erAarsrapport && pMaaned !== valgtMaaned) return false;
        if (erAarsrapport && valgtAar === 2026 && pMaaned < 2) return false;
        return true;
    });

    // Hjælpefunktion til at udregne varighed i minutter ud fra TX/Tid og Sluttid
    function beregnVarighedMinutter(p) {
        let pTid = String(p["Tid"] || '').trim();
        let pTX = String(p["TX"] || '').trim();
        let pSluttidRaw = String(p["Sluttid"] || '').trim();

        if (pTid.includes('T')) pTid = new Date(pTid).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
        else if (pTid !== '' && pTid !== '-') pTid = pTid.substring(0, 5);

        if (pTX.includes('T')) pTX = new Date(pTX).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
        else if (pTX !== '' && pTX !== '-') pTX = pTX.substring(0, 5);

        const startStr = (pTX !== '' && pTX !== '-') ? pTX : ((pTid !== '' && pTid !== '-') ? pTid : '');
        const slutMatch = pSluttidRaw.match(/(\d{1,2})\s*[:.]+\s*(\d{2})/);
        if (!startStr || !slutMatch) return 0;

        const [sh, sm] = startStr.split(':').map(Number);
        const eh = parseInt(slutMatch[1], 10);
        const em = parseInt(slutMatch[2], 10);
        if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return 0;

        let startMins = sh * 60 + sm;
        let endMins = eh * 60 + em;
        if (endMins < startMins) endMins += 24 * 60;

        const diff = endMins - startMins;
        return (diff > 0 && diff <= 16 * 60) ? diff : 0;
    }

    function formaterMinutter(totalMins) {
        if (!totalMins || totalMins <= 0) return '-';
        const t = Math.floor(totalMins / 60);
        const m = totalMins % 60;
        if (t > 0 && m > 0) return `${t} t. ${String(m).padStart(2, '0')} min.`;
        if (t > 0) return `${t} t. 00 min.`;
        return `${m} min.`;
    }

    function formaterVagtTekst(antal) {
        return `${antal} ${antal === 1 ? 'vagt' : 'vagter'}`;
    }

    function udtraekNavne(raaTekst) {
        const resultat = new Map();
        const str = String(raaTekst || '').trim();
        const strLower = str.toLowerCase();

        // Ignorer tomme felter, N/A samt alt med "fra feed" eller "feed fra"
        if (
            str === '' ||
            str === '-' ||
            strLower === 'n/a' ||
            strLower.includes('fra feed') ||
            strLower.includes('feed fra')
        ) {
            return resultat;
        }

        // Fjern evt. "N/A", før der splittes ved komma og skråstreg
        const rensetStr = str.replace(/\bn\/a\b/gi, '');

        rensetStr.split(/[,\/]/).forEach(del => {
            const navn = del.trim();
            const lower = navn.toLowerCase();
            if (
                navn !== '' &&
                lower !== '-' &&
                lower !== 'tba' &&
                lower !== 'tbc' &&
                lower !== 'ingen' &&
                lower !== 'n/a' &&
                !lower.includes('fra feed') &&
                !lower.includes('feed fra')
            ) {
                if (!resultat.has(lower)) resultat.set(lower, navn);
            }
        });
        return resultat;
    }

    // Byg opslag over faste aftalte vagter pr. måned for det valgte år
    const aftaleMap = new Map();
    const aarAftaler = aftalteVagterGlobal[String(valgtAar)] || [];
    aarAftaler.forEach(item => {
        const n = String(item.navn || '').trim();
        const a = parseInt(item.antal, 10);
        if (n !== '' && !isNaN(a) && a > 0) {
            aftaleMap.set(n.toLowerCase(), { navn: n, antalPrMaaned: a });
        }
    });

    const medarbejderMap = new Map();
    const kanalStats = {
        'SPORT LIVE': { aatd: 0, planlagt: 0, total: 0, tbc: 0 },
        'Ekstra Bladet+': { aatd: 0, planlagt: 0, total: 0, tbc: 0 },
        'Bold+': { aatd: 0, planlagt: 0, total: 0, tbc: 0 },
        'Pluto TV': { aatd: 0, planlagt: 0, total: 0, tbc: 0 },
        'Øvrige': { aatd: 0, planlagt: 0, total: 0, tbc: 0 }
    };

    periodeProgrammer.forEach(p => {
        const kommMap = udtraekNavne(p["Kommentator"]);
        const repMap = udtraekNavne(p["Reporter"]);

        // Kombiner pr. produktion: Hvis samme person er både kommentator og reporter på samme produktion, tæller det kun som 1 vagt (Kommentator)
        const vagterPaaProduktion = new Map();
        kommMap.forEach((navn, lower) => vagterPaaProduktion.set(lower, { navn: navn, rolle: 'kommentator' }));
        repMap.forEach((navn, lower) => {
            if (!vagterPaaProduktion.has(lower)) {
                vagterPaaProduktion.set(lower, { navn: navn, rolle: 'reporter' });
            }
        });

        if (vagterPaaProduktion.size === 0) return;

        const normDato = String(p["NormDato"] || '');
        const erAfviklet = (normDato <= idagStr);
        const erTBC = (p["TBC"] && String(p["TBC"]).toUpperCase() === 'X');
        const kanalNavn = String(p["Kanal"] || '').trim();
        const erSportLiveKanal = (kanalNavn === 'SPORT LIVE' || kanalNavn === 'Optagelse');
        const erPlutoKanal = kanalNavn.includes('Pluto TV');
        const varighedMins = beregnVarighedMinutter(p);

        vagterPaaProduktion.forEach((info, lower) => {
            if (!medarbejderMap.has(lower)) {
                medarbejderMap.set(lower, {
                    navn: info.navn,
                    total: 0,
                    tbc: 0,
                    aatd: 0,
                    planlagt: 0,
                    kommentator: 0,
                    reporter: 0,
                    sportLive: 0,
                    ekstern: 0,
                    minutter: 0
                });
            }

            const m = medarbejderMap.get(lower);
            m.total++;
            if (erTBC) m.tbc++;
            if (erAfviklet) m.aatd++;
            else m.planlagt++;

            if (info.rolle === 'reporter') {
                m.reporter++;
            } else {
                m.kommentator++;
            }

            if (erSportLiveKanal) {
                m.sportLive++;
            } else {
                m.ekstern++;
            }

            m.minutter += varighedMins;

            // Opdater kanaltæller for SPORT LIVE (inkl. Optagelse) og de 4 eksterne kategorier
            let statKey = 'Øvrige';
            if (erSportLiveKanal) statKey = 'SPORT LIVE';
            else if (kanalNavn === 'Ekstra Bladet+') statKey = 'Ekstra Bladet+';
            else if (kanalNavn === 'Bold+') statKey = 'Bold+';
            else if (erPlutoKanal) statKey = 'Pluto TV';

            kanalStats[statKey].total++;
            if (erTBC) kanalStats[statKey].tbc++;
            if (erAfviklet) kanalStats[statKey].aatd++;
            else kanalStats[statKey].planlagt++;
        });
    });

    if (medarbejderMap.size === 0) {
        const besked = erFortid
            ? `Der er ikke tilknyttet nogen kommentatorer/værter eller reportere til programmerne i ${periodeTekst}.`
            : `Der er endnu ikke tilknyttet nogen kommentatorer/værter eller reportere til programmerne i ${periodeTekst}.`;
        await visCustomDialog(besked, "alert");
        return;
    }

    // Tilføj faste medarbejdere med 0 vagter i månedsrapporter samt igangværende og afsluttede årsrapporter
    if (!erAarsrapport || valgtAar <= aktueltAarNu) {
        aftaleMap.forEach((aftaleInfo, lower) => {
            if (!medarbejderMap.has(lower)) {
                medarbejderMap.set(lower, {
                    navn: aftaleInfo.navn,
                    total: 0,
                    tbc: 0,
                    aatd: 0,
                    planlagt: 0,
                    kommentator: 0,
                    reporter: 0,
                    sportLive: 0,
                    ekstern: 0,
                    minutter: 0
                });
            }
        });
    }

    const rapportBtn = document.getElementById('btnDownloadRapport');
    const orgTekst = rapportBtn.innerHTML;
    rapportBtn.innerHTML = '⏳';
    rapportBtn.disabled = true;

    let logoData = null;
    try {
        const imgEl = document.querySelector('.title-wrapper img');
        const canvas = document.createElement('canvas');
        canvas.width = imgEl.naturalWidth || imgEl.width || 200;
        canvas.height = imgEl.naturalHeight || imgEl.height || 50;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(imgEl, 0, 0);
        logoData = canvas.toDataURL('image/png');
    } catch(e) { console.log('Kunne ikke hente logo', e); }

    // Sorter medarbejdere efter flest vagter (og alfabetisk ved lige mange vagter)
    const medarbejderListe = Array.from(medarbejderMap.values()).sort((a, b) => {
        if (b.total !== a.total) return b.total - a.total;
        return a.navn.localeCompare(b.navn, 'da');
    });

    // Hjælper til at låse selve vagttallet i midten af kolonnen med TBC og afvigelse i parentes lige til højre
    function formaterAntalMedStatus(antal, tbcAntal = 0, aftaltMaal = null, erFed = false, venstreBredde = 52) {
        const suffixDele = [];

        if (tbcAntal > 0) {
            suffixDele.push({ text: `(${tbcAntal} TBC)`, color: '#000000', bold: true, fontSize: 8 });
        }

        if (aftaltMaal !== null) {
            const diff = antal - aftaltMaal;
            if (diff !== 0) {
                const mellemrum = suffixDele.length > 0 ? ' ' : '';
                const absDiff = Math.abs(diff);
                const farve = diff > 0 ? '#28a745' : '#dc3545';

                suffixDele.push({ text: `${mellemrum}(`, bold: true, fontSize: 8.5, color: '#000000' });
                suffixDele.push({ text: `${absDiff}`, bold: true, fontSize: 8.5, color: farve });
                suffixDele.push({ text: ')', bold: true, fontSize: 8.5, color: '#000000' });
            }
        }

        return {
            columns: [
                {
                    width: venstreBredde,
                    text: `${antal}`,
                    bold: erFed,
                    alignment: 'right',
                    noWrap: true
                },
                {
                    width: '*',
                    text: suffixDele.length > 0 ? suffixDele : '',
                    alignment: 'left',
                    noWrap: true,
                    margin: [0, 0.5, 0, 0]
                }
            ],
            columnGap: 4
        };
    }

    const mainTableBody = [];
    let mainTableWidths = [];

    // Total-tællere til bundlinjen
    let sumTotal = 0, sumTbc = 0, sumAatd = 0, sumPlanlagt = 0;
    let sumKommentator = 0, sumReporter = 0;
    let sumSportLive = 0, sumEkstern = 0, sumMinutter = 0;

    const visOpdelingAatd = (erAarsrapport && valgtAar >= aktueltAarNu);

    if (visOpdelingAatd) {
        mainTableWidths = ['*', 100, 76, 62, 65, 55, 65, 55, 76];
        mainTableBody.push([
            { text: 'Medarbejder', bold: true, fontSize: 9.5, fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'Afviklet (år til dato)', bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'Planlagt', bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'Vagter i alt', bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'Komm./vært', bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'Reporter', bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'SPORT LIVE', bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'Eksterne', bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'Est. tidsforbrug', bold: true, fontSize: 9.5, alignment: 'right', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true }
        ]);

        // Beregn dage i perioden og gåede dage inkl. dags dato (UTC sikrer præcis optælling hen over sommertid og skudår)
        let dageIPerioden = 0;
        let gaaedeDage = 0;
        const antalMaanederIAar = (valgtAar === 2026) ? 10 : 12;

        if (valgtAar === aktueltAarNu) {
            const startMaanedIndex = (valgtAar === 2026) ? 2 : 0; // 2 = marts i 2026, 0 = januar fra 2027+
            const periodeStartUTC = Date.UTC(valgtAar, startMaanedIndex, 1);
            const periodeSlutUTC = Date.UTC(valgtAar, 11, 31);
            const idagUTC = Date.UTC(aktueltAarNu, aktuelMaanedNu, sysNu.getDate());

            dageIPerioden = Math.round((periodeSlutUTC - periodeStartUTC) / 86400000) + 1;
            if (idagUTC >= periodeStartUTC) {
                gaaedeDage = Math.round((idagUTC - periodeStartUTC) / 86400000) + 1;
            }
        }

        medarbejderListe.forEach(m => {
            sumTotal += m.total; sumTbc += m.tbc; sumAatd += m.aatd; sumPlanlagt += m.planlagt;
            sumKommentator += m.kommentator; sumReporter += m.reporter;
            sumSportLive += m.sportLive; sumEkstern += m.ekstern; sumMinutter += m.minutter;

            const aftaleInfo = aftaleMap.get(m.navn.toLowerCase());
            const aatdMaal = (aftaleInfo && gaaedeDage > 0 && dageIPerioden > 0)
                ? Math.round(((aftaleInfo.antalPrMaaned * antalMaanederIAar) / dageIPerioden) * gaaedeDage)
                : null;

            mainTableBody.push([
                { text: m.navn, fontSize: 9.5, bold: true, noWrap: true },
                { ...formaterAntalMedStatus(m.aatd, 0, aatdMaal, false, 52), fontSize: 9.5 },
                { ...formaterAntalMedStatus(m.planlagt, m.tbc, null, false, 40), fontSize: 9.5 },
                { text: `${m.total}`, fontSize: 9.5, bold: true, alignment: 'center' },
                { text: m.kommentator > 0 ? `${m.kommentator}` : '-', fontSize: 9.5, alignment: 'center' },
                { text: m.reporter > 0 ? `${m.reporter}` : '-', fontSize: 9.5, alignment: 'center' },
                { text: m.sportLive > 0 ? `${m.sportLive}` : '-', fontSize: 9.5, alignment: 'center' },
                { text: m.ekstern > 0 ? `${m.ekstern}` : '-', fontSize: 9.5, alignment: 'center' },
                { text: formaterMinutter(m.minutter), fontSize: 9.5, alignment: 'right', noWrap: true }
            ]);
        });

        mainTableBody.push([
            { text: `I alt (${medarbejderListe.length} medarbejdere)`, bold: true, fontSize: 9.5, fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { ...formaterAntalMedStatus(sumAatd, 0, null, true, 52), fontSize: 9.5, fillColor: '#e9ecef', border: [false, true, false, true] },
            { ...formaterAntalMedStatus(sumPlanlagt, sumTbc, null, true, 40), fontSize: 9.5, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: `${sumTotal}`, bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: `${sumKommentator}`, bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: `${sumReporter}`, bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: `${sumSportLive}`, bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: `${sumEkstern}`, bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: formaterMinutter(sumMinutter), bold: true, fontSize: 9.5, alignment: 'right', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true }
        ]);
    } else {
        mainTableWidths = ['*', 120, 85, 75, 85, 75, 85];
        mainTableBody.push([
            { text: 'Medarbejder', bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'Vagter i alt', bold: true, fontSize: 10, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'Komm./vært', bold: true, fontSize: 10, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'Reporter', bold: true, fontSize: 10, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'SPORT LIVE', bold: true, fontSize: 10, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'Eksterne', bold: true, fontSize: 10, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { text: 'Est. tidsforbrug', bold: true, fontSize: 10, alignment: 'right', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true }
        ]);

        // Månedsrapport = x1 | Afsluttet årsrapport = x10 i 2026 (marts-dec) og x12 fra 2027+
        const faktor = erAarsrapport ? (valgtAar === 2026 ? 10 : 12) : 1;

        medarbejderListe.forEach(m => {
            sumTotal += m.total; sumTbc += m.tbc;
            sumKommentator += m.kommentator; sumReporter += m.reporter;
            sumSportLive += m.sportLive; sumEkstern += m.ekstern; sumMinutter += m.minutter;

            const aftaleInfo = aftaleMap.get(m.navn.toLowerCase());
            const periodeMaal = aftaleInfo ? (aftaleInfo.antalPrMaaned * faktor) : null;

            mainTableBody.push([
                { text: m.navn, fontSize: 9.5, bold: true, noWrap: true },
                { ...formaterAntalMedStatus(m.total, m.tbc, periodeMaal, true, 63), fontSize: 9.5 },
                { text: m.kommentator > 0 ? `${m.kommentator}` : '-', fontSize: 9.5, alignment: 'center' },
                { text: m.reporter > 0 ? `${m.reporter}` : '-', fontSize: 9.5, alignment: 'center' },
                { text: m.sportLive > 0 ? `${m.sportLive}` : '-', fontSize: 9.5, alignment: 'center' },
                { text: m.ekstern > 0 ? `${m.ekstern}` : '-', fontSize: 9.5, alignment: 'center' },
                { text: formaterMinutter(m.minutter), fontSize: 9.5, alignment: 'right', noWrap: true }
            ]);
        });

        mainTableBody.push([
            { text: `I alt (${medarbejderListe.length} medarbejdere)`, bold: true, fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true },
            { ...formaterAntalMedStatus(sumTotal, sumTbc, null, true, 63), fontSize: 10, fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: `${sumKommentator}`, bold: true, fontSize: 10, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: `${sumReporter}`, bold: true, fontSize: 10, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: `${sumSportLive}`, bold: true, fontSize: 10, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: `${sumEkstern}`, bold: true, fontSize: 10, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: formaterMinutter(sumMinutter), bold: true, fontSize: 10, alignment: 'right', fillColor: '#e9ecef', border: [false, true, false, true], noWrap: true }
        ]);
    }

    // Selvstændig sektion for SPORT LIVE og eksterne modtagere (inkl. Øvrige)
    const kanalTableBody = [
        [
            { text: 'SPORT LIVE', bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Ekstra Bladet+', bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Bold+', bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Pluto TV', bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] },
            { text: 'Øvrige', bold: true, fontSize: 9.5, alignment: 'center', fillColor: '#e9ecef', border: [false, true, false, true] }
        ],
        [
            { text: formaterVagtTekst(kanalStats['SPORT LIVE'].total), fontSize: 9.5, alignment: 'center' },
            { text: formaterVagtTekst(kanalStats['Ekstra Bladet+'].total), fontSize: 9.5, alignment: 'center' },
            { text: formaterVagtTekst(kanalStats['Bold+'].total), fontSize: 9.5, alignment: 'center' },
            { text: formaterVagtTekst(kanalStats['Pluto TV'].total), fontSize: 9.5, alignment: 'center' },
            { text: formaterVagtTekst(kanalStats['Øvrige'].total), fontSize: 9.5, alignment: 'center' }
        ]
    ];

    const overskrift = `Vagtrapport, ${periodeTekst}`;
    let undertekst1 = 'Månedsoversigt over tildelte vagter for kommentatorer, værter og reportere.';
    if (erAarsrapport) {
        undertekst1 = (valgtAar < aktueltAarNu)
            ? 'Årsoversigt over afviklede vagter for kommentatorer, værter og reportere.'
            : 'Årsoversigt for kommentatorer, værter og reportere (afviklede og planlagte vagter).';
    }
    const undertekst2 = 'Estimeret tidsforbrug er baseret på gennemsnitlige/anslåede varigheder.';

    const genDatoTekst = `${sysNu.getDate()}. ${maanedNavne[sysNu.getMonth()]} ${sysNu.getFullYear()} kl. ${String(sysNu.getHours()).padStart(2, '0')}.${String(sysNu.getMinutes()).padStart(2, '0')}`;
    const genereretLinje = `Denne rapport er genereret d. ${genDatoTekst}`;

    const docDefinition = {
        pageOrientation: 'landscape',
        pageMargins: [40, 115, 40, 44],
        defaultStyle: { color: '#000000' },
        header: function() {
            return {
                margin: [32, 20, 40, 0],
                columns: [
                    {
                        stack: [
                            logoData ? { image: logoData, width: 270 } : { text: 'SPORT LIVE', fontSize: 36, bold: true, color: '#dc5e11' },
                            { text: overskrift, fontSize: 19, bold: true, margin: [10, 6, 0, 0], color: '#000000' }
                        ],
                        width: '*'
                    },
                    {
                        stack: [
                            { text: undertekst1, italics: true, fontSize: 10, alignment: 'right', color: '#000000' },
                            { text: undertekst2, italics: true, fontSize: 10, alignment: 'right', color: '#000000', margin: [0, 6, 0, 0] }
                        ],
                        width: 'auto',
                        margin: [0, 42, 0, 0]
                    }
                ]
            };
        },
        footer: function(currentPage, pageCount) {
            if (currentPage !== pageCount) return null;
            return {
                text: genereretLinje,
                italics: true,
                fontSize: 8.5,
                color: '#666666',
                margin: [40, 12, 40, 0]
            };
        },
        content: [
            {
                table: {
                    headerRows: 1,
                    widths: mainTableWidths,
                    body: mainTableBody
                },
                layout: {
                    fillColor: function (rowIndex, node) {
                        if (rowIndex === 0 || rowIndex === node.table.body.length - 1) return '#e9ecef';
                        return (rowIndex % 2 === 0) ? '#f8f9fa' : null;
                    },
                    hLineWidth: function (i, node) {
                        if (i === 0 || i === node.table.body.length) return 0;
                        if (i === 1 || i === node.table.body.length - 1) return 1;
                        return 0.5;
                    },
                    vLineWidth: function () { return 0; },
                    hLineColor: function (i, node) {
                        return (i === 1 || i === node.table.body.length - 1) ? '#adb5bd' : '#e1e4e8';
                    },
                    paddingTop: function() { return 6; },
                    paddingBottom: function() { return 6; }
                }
            },
            {
                text: 'Fordeling af vagter på SPORT LIVE og eksterne modtagere',
                bold: true,
                fontSize: 11,
                margin: [0, 22, 0, 6]
            },
            {
                table: {
                    headerRows: 1,
                    widths: ['*', '*', '*', '*', '*'],
                    body: kanalTableBody
                },
                layout: {
                    fillColor: function (rowIndex) { return rowIndex === 0 ? '#e9ecef' : '#f8f9fa'; },
                    hLineWidth: function (i, node) { return (i === 0 || i === node.table.body.length) ? 0 : 0.5; },
                    vLineWidth: function () { return 0; },
                    hLineColor: function () { return '#e1e4e8'; },
                    paddingTop: function() { return 6; },
                    paddingBottom: function() { return 6; }
                }
            }
        ]
    };

    try {
        pdfMake.createPdf(docDefinition).download(`SPORT LIVE - Vagtrapport (${periodeTekst}).pdf`);
    } catch(e) {
        alert('Der skete en fejl ved generering af vagtrapporten.');
        console.error(e);
    }

    rapportBtn.innerHTML = orgTekst;
    rapportBtn.disabled = false;
}

async function sendMaanedsVagtplan() {
    if (brugerRolle !== "Superadmin") return;
    if (visKunIdag || valgtMaaned === -1) return;

    const maanedNavne = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];
    const maanedNavn = maanedNavne[valgtMaaned];
    const maanedKey = `${valgtAar}-${String(valgtMaaned + 1).padStart(2, '0')}`;

    if (sendteVagtplanerGlobal.includes(maanedKey)) {
        await visCustomDialog(`Vagtplanen for ${maanedNavn} ${valgtAar} er allerede blevet sendt ud.`, "alert");
        return;
    }

    // Find alle produktioner i den valgte måned (baseret på Dato / NormDato)
    const maanedsProgrammer = alleProgrammerGlobal.filter(p => {
        const normDato = p["NormDato"] || "";
        if (!normDato) return false;
        const parts = normDato.split('-');
        if (parts.length !== 3) return false;
        const pAar = parseInt(parts[0], 10);
        const pMaaned = parseInt(parts[1], 10) - 1;
        return (pAar === valgtAar && pMaaned === valgtMaaned);
    });

    // Indsaml unikke navne fra Kommentator og Reporter (ignorer "Engelsk fra feed")
    const fundneNavneMap = new Map();
    maanedsProgrammer.forEach(p => {
        ['Kommentator', 'Reporter'].forEach(felt => {
            const raaVal = String(p[felt] || '').trim().replace(/\bn\/a\b/gi, '');
            if (raaVal !== '' && raaVal !== '-') {
                raaVal.split(/[,\/]/).forEach(del => {
                    const navn = del.trim();
                    const lower = navn.toLowerCase();
                    if (
                        navn !== '' &&
                        lower !== '-' &&
                        lower !== 'tba' &&
                        lower !== 'tbc' &&
                        lower !== 'ingen' &&
                        lower !== 'n/a' &&
                        !lower.includes('fra feed') &&
                        !lower.includes('feed fra')
                    ) {
                        if (!fundneNavneMap.has(lower)) {
                            fundneNavneMap.set(lower, navn);
                        }
                    }
                });
            }
        });
    });

    if (fundneNavneMap.size === 0) {
        await visCustomDialog(`Der er endnu ikke tilknyttet nogen kommentatorer/værter eller reportere til programmerne i ${maanedNavn} ${valgtAar}.`, "alert");
        return;
    }

    // Tjek hvem der findes i arket 'Brugere'
    const kendteLower = kendteBrugereGlobal.map(n => String(n).trim().toLowerCase());
    const modtagereFundet = [];
    const ukendteNavne = [];

    fundneNavneMap.forEach((originalNavn, lowerNavn) => {
        if (kendteLower.includes(lowerNavn)) {
            modtagereFundet.push(originalNavn);
        } else {
            ukendteNavne.push(originalNavn);
        }
    });

    if (modtagereFundet.length === 0) {
        await visCustomDialog(`Ingen af de tilknyttede personer i ${maanedNavn} ${valgtAar} (${ukendteNavne.join(', ')}) blev fundet i systemet.\n\nDer kan derfor ikke sendes nogen e-mails.`, "alert");
        return;
    }

    let dialogTekst = `Du er ved at sende vagtplanen for ${maanedNavn} ${valgtAar}\ntil ${modtagereFundet.length} ${modtagereFundet.length === 1 ? 'person' : 'kommentatorer/værter og reportere'}:\n\n• ${modtagereFundet.join('\n• ')}`;
    
    if (ukendteNavne.length > 0) {
        dialogTekst += `\n\nFølgende personer findes ikke i systemet\nog vil derfor IKKE modtage en e-mail:\n\n• ${ukendteNavne.join('\n• ')}`;
    }

    dialogTekst += `\n\nØnsker du at fortsætte?`;

    const bekraeft = await visCustomDialog(dialogTekst, "confirm");
    if (!bekraeft) return;

    const btn = document.getElementById('btnSendVagtplan');
    btn.disabled = true;
    btn.textContent = "Sender vagtplan...";

    try {
        const response = await fetch(scriptURL, {
            method: 'POST',
            body: JSON.stringify({
                action: "send_vagtplan",
                aar: valgtAar,
                maaned: valgtMaaned,
                maanedKey: maanedKey
            }),
            headers: { 'Content-Type': 'text/plain;charset=utf-8' }
        });

        const result = await response.json();

        if (result.success) {
            if (!sendteVagtplanerGlobal.includes(maanedKey)) {
                sendteVagtplanerGlobal.push(maanedKey);
            }
            opdaterFiltreUI();

            const filtreredeMissing = (result.missingNames || []).filter(n => { const l = String(n).trim().toLowerCase(); return l !== 'n/a' && l !== 'n' && l !== 'a' && !l.includes('fra feed') && !l.includes('feed fra'); });

            let succesTekst = `Vagtplanen for ${maanedNavn} ${valgtAar} er nu sendt ud til ${result.sentCount} ${result.sentCount === 1 ? 'modtager' : 'modtagere'}.`;
            if (filtreredeMissing.length > 0) {
                succesTekst += `\n\nSprunget over (findes ikke i systemet):\n• ${filtreredeMissing.join('\n• ')}`;
            }
            await visCustomDialog(succesTekst, "alert");
        } else {
            await visCustomDialog(result.message || "Der opstod en fejl ved udsendelse af vagtplanen.", "alert");
            opdaterFiltreUI();
        }
    } catch (error) {
        console.error("Fejl ved udsendelse af vagtplan:", error);
        await visCustomDialog("Der opstod en netværksfejl. Prøv igen.", "alert");
        opdaterFiltreUI();
    }
}

// --- AUTO-UDFYLD EST. SLUTTID ---
function autoUdfyldSluttid() {
    const sluttidFelt = document.getElementById('Sluttid');
    const sportsgrenFelt = document.getElementById('Sportsgren');
    const tidFelt = document.getElementById('Tid');
    const titelFelt = document.getElementById('Programtitel');

    if (!sluttidFelt || !sportsgrenFelt || !tidFelt) return;

    const sportsgrenInput = sportsgrenFelt.value.trim().toLowerCase();
    const tidInput = tidFelt.value.trim();
    const titelInput = titelFelt ? titelFelt.value.trim().toLowerCase() : "";
    const nuvaerendeSluttid = sluttidFelt.value.trim();

    // REGEL 5: Slet Sluttid, hvis Tid gøres tom
    if (tidInput === "") {
        sluttidFelt.value = "";
        // Vi nulstiller kun tiden i hukommelsen, ikke hele objektet, så den overlever sletning
        if (lastAutoSluttidContext) lastAutoSluttidContext.tid = ""; 
        return;
    }

    // Hvis vi ikke har en context, forsøg at bygge den (fx når vinduet lige er åbnet)
    if (!lastAutoSluttidContext) {
        lastAutoSluttidContext = {
            tid: tidInput,
            sportsgren: sportsgrenInput,
            titel: titelInput
        };
    }

    // Tjek om der rent faktisk er sket en ændring, vi skal reagere på
    const tidAendret = tidInput !== lastAutoSluttidContext.tid;
    const sportAendret = sportsgrenInput !== lastAutoSluttidContext.sportsgren || titelInput !== lastAutoSluttidContext.titel;

    if (!tidAendret && !sportAendret) {
        // REGEL 2 & 3: Hvis intet er ændret, og der allerede står noget (evt. manuelt), gør ingenting.
        // Hvis der IKKE står noget, og vi har de nødvendige data, så udregn for første gang.
        if (nuvaerendeSluttid !== "") return; 
    }

    // Hjælpefunktion til at udregne varighed
    function hentVarighed(sport, titel) {
        if (sport === "fodbold") return 120;
        if (sport === "basketball" || sport === "basket") return titel.includes("overtime") ? 60 : 135;
        if (sport === "volleyball" || sport === "volley") return 120;
        if (sport === "floorball") return 120;
        if (sport === "futsal") return 120;
        if (sport === "amr. fodbold" || sport.includes("amerikansk fodbold")) return 180;
        if (sport === "ishockey") return 140;
        if (sport === "håndbold") return 90;
        return 0; // Ikke genkendt
    }

    const varighed = hentVarighed(sportsgrenInput, titelInput);

    // REGEL 4: Hvis KUN Tid er ændret, og vi allerede har en Sluttid, forskyder vi Sluttiden tilsvarende
    if (tidAendret && !sportAendret && nuvaerendeSluttid !== "" && lastAutoSluttidContext.tid !== "") {
        let [gammelTh, gammelTm] = lastAutoSluttidContext.tid.split(':').map(Number);
        let [nyTh, nyTm] = tidInput.split(':').map(Number);
        let [slutTh, slutTm] = nuvaerendeSluttid.split(':').map(Number);

        if (!isNaN(gammelTh) && !isNaN(nyTh) && !isNaN(slutTh)) {
            let gammelTidMins = (gammelTh * 60) + gammelTm;
            let nyTidMins = (nyTh * 60) + nyTm;
            let forskelMins = nyTidMins - gammelTidMins;

            let slutMins = (slutTh * 60) + slutTm;
            let nySlutMins = slutMins + forskelMins;

            if (nySlutMins < 0) nySlutMins += 24 * 60; // Håndter negativ tid over midnat
            
            let nyTimer = Math.floor(nySlutMins / 60) % 24;
            let nyMinutter = nySlutMins % 60;

            sluttidFelt.value = String(nyTimer).padStart(2, '0') + ':' + String(nyMinutter).padStart(2, '0');
        }
    } 
    // REGEL 2 & 4: Hvis Sportsgren er ændret (eller det er første indtastning) OG vi har en gyldig sport
    else if (varighed > 0) {
        let [timer, minutter] = tidInput.split(':').map(Number);
        if (!isNaN(timer) && !isNaN(minutter)) {
            let totalMinutter = (timer * 60) + minutter + varighed;
            let nyTimer = Math.floor(totalMinutter / 60) % 24;
            let nyMinutter = totalMinutter % 60;
            sluttidFelt.value = String(nyTimer).padStart(2, '0') + ':' + String(nyMinutter).padStart(2, '0');
        }
    }

    // Opdater hukommelsen til næste gang der tastes i et felt
    lastAutoSluttidContext = {
        tid: tidInput,
        sportsgren: sportsgrenInput,
        titel: titelInput
    };
}


// -----------------------------------------------------------------

// --- REGLER OG AUTO-UDFYLD FOR OPTAKT (TX) ---
function hentAftaltOptaktMinutter(kanal, sportsgren, unit, titel) {
    const kanalUpper = String(kanal || '').trim().toUpperCase();
    if (kanalUpper !== 'SPORT LIVE') return null;

    const sportLower = String(sportsgren || '').trim().toLowerCase();
    const unitUpper = String(unit || '').trim().toUpperCase();
    const titelLower = String(titel || '').trim().toLowerCase();

    const obUnits = ["OB", "OB 7", "OB 9", "OB 7+9", "MINITECH", "NOWTEK OB1", "NOWTEK OB2", "SAM OB"];
    const boksUnits = ["BOKS", "BOKS 1", "BOKS 2", "BOKS 3", "BOKS 4", "BOKS 5", "BOKS 6", "BOKS 7"];

    const optaktRegler = [
        {
            match: () => sportLower === "basketball" && obUnits.includes(unitUpper) && titelLower.includes("basketliga"),
            minutter: 30
        },
        {
            match: () => sportLower === "basketball" && obUnits.includes(unitUpper) && titelLower.includes("danmark"),
            minutter: 20
        },
        {
            match: () => sportLower === "basketball" && boksUnits.includes(unitUpper) && titelLower.includes("danmark"),
            minutter: 10
        }
    ];

    const aktivRegel = optaktRegler.find(r => r.match());
    return aktivRegel ? aktivRegel.minutter : null;
}

function beregnForventetTX(tidStr, optaktMinutter) {
    if (!tidStr || optaktMinutter === null) return "";
    const parts = tidStr.trim().split(':');
    if (parts.length < 2) return "";
    const timer = parseInt(parts[0], 10);
    const minutter = parseInt(parts[1], 10);
    if (isNaN(timer) || isNaN(minutter)) return "";

    let totalMinutter = (timer * 60) + minutter - optaktMinutter;
    if (totalMinutter < 0) totalMinutter += 24 * 60;

    const nyTimer = Math.floor(totalMinutter / 60) % 24;
    const nyMinutter = totalMinutter % 60;
    return String(nyTimer).padStart(2, '0') + ':' + String(nyMinutter).padStart(2, '0');
}

function initAutoTXState() {
    const tidEl = document.getElementById('Tid');
    const txEl = document.getElementById('TX');
    const kanalEl = document.getElementById('Kanal');
    const sportEl = document.getElementById('Sportsgren');
    const unitEl = document.getElementById('Unit');
    const titelEl = document.getElementById('Programtitel');
    if (!tidEl || !txEl || !kanalEl || !sportEl || !unitEl || !titelEl) return;

    const aftaltMinutter = hentAftaltOptaktMinutter(kanalEl.value, sportEl.value, unitEl.value, titelEl.value);
    const forventetTX = beregnForventetTX(tidEl.value, aftaltMinutter);
    const nuvaerendeTX = txEl.value.trim().substring(0, 5);

    // Tillad kun auto-opdatering, hvis TX er uberørt/følger reglen (beskytter eksisterende manuelle TX-tider ved redigering)
    txAutoStyret = (nuvaerendeTX === forventetTX);
}

function autoUdfyldTX() {
    if (!txAutoStyret) return;

    const tidEl = document.getElementById('Tid');
    const txEl = document.getElementById('TX');
    const kanalEl = document.getElementById('Kanal');
    const sportEl = document.getElementById('Sportsgren');
    const unitEl = document.getElementById('Unit');
    const titelEl = document.getElementById('Programtitel');
    if (!tidEl || !txEl || !kanalEl || !sportEl || !unitEl || !titelEl) return;

    const aftaltMinutter = hentAftaltOptaktMinutter(kanalEl.value, sportEl.value, unitEl.value, titelEl.value);
    txEl.value = beregnForventetTX(tidEl.value, aftaltMinutter);
}

window.onload = function() {
    const yearContainer = document.getElementById('yearFilterContainer');
    const aktueltAar = new Date().getFullYear();
    
    // Nyt loop: Starter ALTID i 2026 og fortsætter til og med det aktuelle år + 2
    for (let a = 2026; a <= aktueltAar + 2; a++) {
        yearContainer.innerHTML += `<span class="year-option" id="year-${a}" onclick="filtrerAar(${a})">${a}</span>`;
    }

    // Aflæs evt. måned (periode) og søgeord (sog) direkte fra link i e-mail
    const urlParams = new URLSearchParams(window.location.search);
    const periodeParam = urlParams.get('periode');
    if (periodeParam && /^\d{4}-\d{2}$/.test(periodeParam)) {
        const [pAar, pMaaned] = periodeParam.split('-').map(Number);
        valgtAar = pAar;
        valgtMaaned = pMaaned - 1;
        visKunIdag = false;
    }
    const sogParam = urlParams.get('sog');
    if (sogParam) {
        const sInput = document.getElementById('searchInput');
        const cBtn = document.getElementById('clearSearchBtn');
        if (sInput) sInput.value = sogParam;
        if (cBtn) cBtn.style.display = 'block';
    }

   // Gendan evt. aktiv visning efter automatisk versions- eller nat-opdatering
    const autoReloadRaw = sessionStorage.getItem('sportlive_auto_reload_ui');
    let autoReloadScrollTop = null;
    if (autoReloadRaw) {
        sessionStorage.removeItem('sportlive_auto_reload_ui');
        try {
            const ui = JSON.parse(autoReloadRaw);
            if (!periodeParam) {
                if (typeof ui.valgtAar === 'number') valgtAar = ui.valgtAar;
                if (typeof ui.valgtMaaned === 'number') valgtMaaned = ui.valgtMaaned;
                if (typeof ui.visKunIdag === 'boolean') visKunIdag = ui.visKunIdag;
            }
            if (typeof ui.visKunMineVagter === 'boolean') visKunMineVagter = ui.visKunMineVagter;
            const tf = document.getElementById('typeFilter');
            if (tf && ui.typeFilter) tf.value = ui.typeFilter;
            if (!sogParam && typeof ui.search === 'string' && ui.search !== '') {
                const sInput = document.getElementById('searchInput');
                const cBtn = document.getElementById('clearSearchBtn');
                if (sInput) sInput.value = ui.search;
                if (cBtn) cBtn.style.display = 'block';
            }
            if (typeof ui.scrollTop === 'number') autoReloadScrollTop = ui.scrollTop;
        } catch (e) {}
    }

    const gemtBruger = localStorage.getItem('sportlive_user');
    const gemtRolle = localStorage.getItem('sportlive_role');
    const gemtNavn = localStorage.getItem('sportlive_navn');
    const gemtPassLen = localStorage.getItem('sportlive_passlen');
    const gemtNotifMode = localStorage.getItem('sportlive_notif_mode');
    const gemtNotif = localStorage.getItem('sportlive_notif'); 
    
    if (gemtBruger && gemtRolle) {
        aktuelBruger = gemtBruger;
        brugerRolle = normaliserInternRolle(gemtRolle);
        aktueltNavn = gemtNavn || gemtBruger;
        aktuelPassLen = gemtPassLen || 8;
        if (gemtNotifMode === "all" || gemtNotifMode === "mine" || gemtNotifMode === "none") {
            aktuelNotifMode = gemtNotifMode;
        } else {
            aktuelNotifMode = (gemtNotif === "true") ? "all" : "none";
        }
        aktuelNotifikation = (aktuelNotifMode === "all"); 
        afslutLogin();

        if (autoReloadScrollTop !== null && autoReloadScrollTop > 0) {
            const scrollCheck = setInterval(() => {
                const tbl = document.getElementById('programTable');
                const tc = document.querySelector('.table-container');
                if (tbl && tbl.style.display === 'table' && tc) {
                    tc.scrollTop = autoReloadScrollTop;
                    clearInterval(scrollCheck);
                }
            }, 100);
            setTimeout(() => clearInterval(scrollCheck), 10000);
        }
    } else {
        document.getElementById('loginOverlay').style.display = 'flex';
        document.getElementById('loginUsername').focus();
    }

    // Automatisk versions-tjek (GitHub) og natlig oprydning
    const opstartsDato = new Date();
    const opstartsDatoStr = `${opstartsDato.getFullYear()}-${String(opstartsDato.getMonth() + 1).padStart(2, '0')}-${String(opstartsDato.getDate()).padStart(2, '0')}`;
    let aktivKodeSignatur = null;

    async function hentKodeSignatur(tvingFriskCache = false) {
        if (window.location.protocol === 'file:') return null;
        const filer = [window.location.href.split('#')[0], 'app.js', 'style.css'];
        const dele = await Promise.all(filer.map(async (fil) => {
            const res = await fetch(fil, { cache: tvingFriskCache ? 'reload' : 'no-cache' });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const txt = await res.text();
            let hash = 5381;
            for (let i = 0; i < txt.length; i++) {
                hash = ((hash << 5) + hash) ^ txt.charCodeAt(i);
            }
            return (hash >>> 0).toString(36) + ':' + txt.length;
        }));
        return dele.join('|');
    }

    hentKodeSignatur(false).then(sig => { aktivKodeSignatur = sig; }).catch(() => {});

    setInterval(async () => {
        let erForstyrret = false;
        
        document.querySelectorAll('.detail-row').forEach(row => {
            if (row.style.display === 'table-row') erForstyrret = true;
        });
        
        if (document.getElementById('programModal').style.display === 'block') erForstyrret = true;
        if (document.getElementById('profileModal').style.display === 'flex') erForstyrret = true;
        if (document.getElementById('customDialog').style.display === 'flex') erForstyrret = true;
        
        const techM = document.getElementById('techModal');
        if (techM && techM.style.display === 'block') erForstyrret = true;

        const mcrM = document.getElementById('mcrModal');
        if (mcrM && mcrM.style.display === 'flex') erForstyrret = true;

        const aktivEl = document.activeElement;
        if (aktivEl && (aktivEl.id === 'searchInput' || aktivEl.id === 'typeFilter' || aktivEl.id === 'mobileMonthFilter')) {
            erForstyrret = true;
        }
        if (brugerRolle === "") {
            const uVal = document.getElementById('loginUsername')?.value || '';
            const pVal = document.getElementById('loginPassword')?.value || '';
            if (uVal !== '' || pVal !== '') erForstyrret = true;
        }

        if (erForstyrret) return;

        // 1. Tjek om koden på GitHub er ændret, eller om vi har passeret kl. 04:00 på et nyt døgn
        try {
            const nu = new Date();
            const nuDatoStr = `${nu.getFullYear()}-${String(nu.getMonth() + 1).padStart(2, '0')}-${String(nu.getDate()).padStart(2, '0')}`;
            const natligOprydning = (nuDatoStr !== opstartsDatoStr && nu.getHours() >= 4);

            const nySignatur = await hentKodeSignatur(false);
            const nyKodeFundet = Boolean(aktivKodeSignatur && nySignatur && nySignatur !== aktivKodeSignatur);

            if (!aktivKodeSignatur && nySignatur) {
                aktivKodeSignatur = nySignatur;
            }

            const sidsteReload = Number(sessionStorage.getItem('sportlive_last_autoreload') || 0);
            if ((nyKodeFundet || natligOprydning) && (Date.now() - sidsteReload > 300000)) {
                await hentKodeSignatur(true); // Tvinger nye filer ind i browserens cache før reload
                sessionStorage.setItem('sportlive_last_autoreload', String(Date.now()));

                const skiftedeMaanedPaaDefaultVisning = (
                    natligOprydning &&
                    !visKunIdag &&
                    valgtAar === opstartsDato.getFullYear() &&
                    valgtMaaned === opstartsDato.getMonth() &&
                    (nu.getFullYear() !== opstartsDato.getFullYear() || nu.getMonth() !== opstartsDato.getMonth())
                );

                const tc = document.querySelector('.table-container');
                sessionStorage.setItem('sportlive_auto_reload_ui', JSON.stringify({
                    valgtAar: skiftedeMaanedPaaDefaultVisning ? nu.getFullYear() : valgtAar,
                    valgtMaaned: skiftedeMaanedPaaDefaultVisning ? nu.getMonth() : valgtMaaned,
                    visKunIdag: visKunIdag,
                    visKunMineVagter: visKunMineVagter,
                    typeFilter: document.getElementById('typeFilter')?.value || 'alle',
                    search: document.getElementById('searchInput')?.value || '',
                    scrollTop: tc ? tc.scrollTop : 0
                }));

                window.location.reload();
                return;
            }
        } catch (e) {}

        // 2. Almindelig baggrundsopdatering af programdata
        if (brugerRolle !== "") {
            loadProgrammer(true);
        }
    }, 600000);
    
    // Lyt efter ændringer til brug for auto-udregning af sluttid
    document.getElementById('Sportsgren').addEventListener('input', autoUdfyldSluttid);
    document.getElementById('Sportsgren').addEventListener('change', autoUdfyldSluttid);
    document.getElementById('Programtitel').addEventListener('input', autoUdfyldSluttid);
    document.getElementById('Tid').addEventListener('input', autoUdfyldSluttid);
    document.getElementById('Unit').addEventListener('input', opdaterProducerLabel);
    document.getElementById('Unit').addEventListener('change', opdaterProducerLabel);
    document.getElementById('Kanal').addEventListener('input', function() {
        if (this.value === 'Optagelse') {
            document.getElementById('group-Premieredato').style.display = 'flex';
            const txGroup = document.getElementById('group-TX');
            if(txGroup) txGroup.style.display = 'none';
            document.getElementById('TX').value = '';
            txAutoStyret = true;
        } else {
            document.getElementById('group-Premieredato').style.display = 'none';
            const txGroup = document.getElementById('group-TX');
            if(txGroup) txGroup.style.display = 'flex';
        }
    });

    // Lyt efter ændringer til auto-udfyldning af TX
    ['Kanal', 'Sportsgren', 'Unit', 'Programtitel', 'Tid'].forEach(feltId => {
        const el = document.getElementById(feltId);
        if (el) {
            el.addEventListener('input', autoUdfyldTX);
            el.addEventListener('change', autoUdfyldTX);
        }
    });

    // Slå auto-TX fra, så snart brugeren selv taster eller sletter i TX-feltet
    const txInput = document.getElementById('TX');
    if (txInput) {
        txInput.addEventListener('input', () => { txAutoStyret = false; });
        txInput.addEventListener('change', () => { txAutoStyret = false; });
    }
};

var modal = document.getElementById("programModal");
var profilModal = document.getElementById("profileModal");

function opdaterProducerLabel() {
    const unitEl = document.getElementById('Unit');
    const prodEl = document.getElementById('Producer');
    if (!unitEl || !prodEl || !prodEl.previousElementSibling) return;
    const erEFP = unitEl.value.trim().toUpperCase() === 'EFP';
    prodEl.previousElementSibling.textContent = erEFP ? 'Fotograf' : 'Producer';
}

function openModal() {
    opdaterProducerLabel();
    opdaterNoterTaeller();
    initAutoTXState();
    modal.style.display = "block";
}
function closeModal() { modal.style.display = "none"; }

let touchstartX = 0;
let touchendX = 0;

const tableContainerEl = document.querySelector('.table-container');

if (tableContainerEl) {
    tableContainerEl.addEventListener('touchstart', e => {
        touchstartX = e.changedTouches[0].screenX;
    }, {passive: true});

    tableContainerEl.addEventListener('touchend', e => {
        touchendX = e.changedTouches[0].screenX;
        handterMobileSwipe();
    }, {passive: true});
}

function handterMobileSwipe() {
    if (window.innerWidth <= 900) {
        if (touchendX > touchstartX + 60) {
            document.body.classList.add('show-mobile-weekday');
        } 
        else if (touchendX < touchstartX - 60) {
            document.body.classList.remove('show-mobile-weekday');
        }
    }
}