import React, { createContext, useContext, useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import "./styles.css";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const viteEnv = (import.meta as unknown as { env?: Record<string, string> }).env ?? {};
const configuredApiUrl = viteEnv.VITE_API_URL?.trim();
export const API = configuredApiUrl
  ? `${configuredApiUrl.replace(/\/$/, "")}/api/v1`
  : ["localhost", "127.0.0.1"].includes(window.location.hostname)
    ? `${window.location.protocol}//${window.location.hostname}:4000/api/v1`
    : /^(\d{1,3}\.){3}\d{1,3}$/.test(window.location.hostname)
      ? `${window.location.protocol}//${window.location.hostname}:4000/api/v1`
      : "/api/v1";

type Language = "en" | "hi";
type AppRole = "FARMER" | "HUB_OPERATOR" | "INDUSTRIAL_BUYER" | "ADMIN";
type SessionUser = { id: string; email: string; role: AppRole; name?: string; verified?: string };
type NotificationItem = { id: string; title: string; body: string; createdAt: string };
const SHOW_DEMO_ACCOUNTS = import.meta.env.DEV
  ? import.meta.env.VITE_DEMO_MODE !== "false"
  : import.meta.env.VITE_DEMO_MODE === "true";

const hindiTranslations: Record<string, string> = {
  "Research": "अनुसंधान",
  "Materials": "सामग्री",
  "Sell residue": "अवशेष बेचें",
  "Request material": "सामग्री का अनुरोध",
  "Procurement": "खरीद",
  "Sales": "बिक्री",
  "Inventory": "भंडार",
  "Circular rural bioeconomy": "चक्रीय ग्रामीण जैव-अर्थव्यवस्था",
  "Turning Residue Into Industrial Value": "कृषि अवशेषों को औद्योगिक मूल्य में बदलना",
  "A traceable platform proposed for farmers, village processing hubs and industrial fuel buyers.": "किसानों, गांव के प्रसंस्करण केंद्रों और औद्योगिक ईंधन खरीदारों के लिए प्रस्तावित एक पता लगाने योग्य मंच।",
  "Explore the data": "आंकड़े देखें",
  "Read the research": "अनुसंधान पढ़ें",
  "Farmers & FPOs": "किसान और किसान उत्पादक संगठन",
  "Register residue, schedule collection and track earnings.": "अवशेष दर्ज करें, संग्रह तय करें और कमाई देखें।",
  "Processing hubs": "प्रसंस्करण केंद्र",
  "Verify intake, batches, laboratory quality and published lots.": "आवक, बैच, प्रयोगशाला गुणवत्ता और प्रकाशित खेपों की पुष्टि करें।",
  "Industrial buyers": "औद्योगिक खरीदार",
  "Browse quality-verified lots and manage delivery acceptance.": "गुणवत्ता-जाँची खेपें देखें और डिलीवरी की स्वीकृति प्रबंधित करें।",
  "Institutional research framework": "संस्थागत अनुसंधान रूपरेखा",
  "A circular platform for residue valorization": "अवशेषों के मूल्यवर्धन के लिए एक चक्रीय मंच",
  "AgroLoop studies how decentralized thermochemical conversion and a traceable three-sided marketplace can reduce open-burning pressure while supplying engineered industrial fuel.": "AgroLoop यह अध्ययन करता है कि विकेन्द्रीकृत ताप-रासायनिक रूपांतरण और पता लगाने योग्य त्रिपक्षीय बाज़ार खुले में अवशेष जलाने के दबाव को कम करते हुए तैयार औद्योगिक ईंधन की आपूर्ति कैसे कर सकते हैं।",
  "3 research objectives": "3 अनुसंधान उद्देश्य",
  "5 tonne/day reference hub": "5 टन/दिन का संदर्भ केंद्र",
  "350–500°C calibration range": "350–500°C अंशांकन सीमा",
  "Potential SDG contributions": "संभावित सतत विकास लक्ष्य योगदान",
  "The 17 Sustainable Development Goals": "17 सतत विकास लक्ष्य",
  "Potential target alignment:": "संभावित लक्ष्य संरेखण:",
  "View official UN SDG targets": "संयुक्त राष्ट्र के आधिकारिक SDG लक्ष्य देखें",
  "All 17 Sustainable Development Goals": "सभी 17 सतत विकास लक्ष्य",
  "The UN numbers its goals from 1 to 17. The highlighted goals are the ones with a plausible connection to this proposal; the others are not claimed as aligned.": "संयुक्त राष्ट्र के लक्ष्य 1 से 17 तक क्रमांकित हैं। हाइलाइट किए गए लक्ष्यों का इस प्रस्ताव से संभावित संबंध है; अन्य लक्ष्यों के साथ संरेखण का दावा नहीं किया गया है।",
  "Potential link identified": "संभावित संबंध",
  "No direct link identified in the current proposal": "वर्तमान प्रस्ताव में कोई प्रत्यक्ष संबंध नहीं पहचाना गया",
  "No Poverty": "गरीबी उन्मूलन",
  "Zero Hunger": "शून्य भुखमरी",
  "Good Health and Well-being": "अच्छा स्वास्थ्य और खुशहाली",
  "Quality Education": "गुणवत्तापूर्ण शिक्षा",
  "Gender Equality": "लैंगिक समानता",
  "Clean Water and Sanitation": "स्वच्छ जल और स्वच्छता",
  "Reduced Inequalities": "असमानताओं में कमी",
  "Sustainable Cities and Communities": "टिकाऊ शहर और समुदाय",
  "Life Below Water": "जल के नीचे जीवन",
  "Life on Land": "धरती पर जीवन",
  "Peace, Justice and Strong Institutions": "शांति, न्याय और सशक्त संस्थान",
  "Partnerships for the Goals": "लक्ष्यों के लिए साझेदारी",
  "Research page sections": "अनुसंधान पृष्ठ के अनुभाग",
  "Potential contributions only": "केवल संभावित योगदान",
  "These links describe the project's intended contribution. They are not verified SDG outcomes or certification; measured lifecycle and social data are required.": "ये संबंध परियोजना के अपेक्षित योगदान बताते हैं। ये सत्यापित SDG परिणाम या प्रमाणन नहीं हैं; इनके लिए मापे गए जीवन-चक्र और सामाजिक आंकड़े आवश्यक हैं।",
  "SDG 7": "SDG 7",
  "Affordable and clean energy": "सस्ती और स्वच्छ ऊर्जा",
  "Potential link: locally produced bio-coal may provide an alternative fuel when biomass is sustainably sourced and lifecycle emissions are demonstrated.": "संभावित संबंध: टिकाऊ स्रोत से प्राप्त बायोमास और प्रमाणित जीवन-चक्र उत्सर्जन की स्थिति में स्थानीय बायो-कोल वैकल्पिक ईंधन दे सकता है।",
  "SDG 8": "SDG 8",
  "Decent work and economic growth": "सम्मानजनक कार्य और आर्थिक विकास",
  "Potential link: organized residue collection and village processing could create rural market access and livelihood opportunities.": "संभावित संबंध: व्यवस्थित अवशेष संग्रह और गांवों में प्रसंस्करण से ग्रामीण बाजार पहुंच और आजीविका के अवसर बन सकते हैं।",
  "SDG 9": "SDG 9",
  "Industry, innovation and infrastructure": "उद्योग, नवाचार और बुनियादी ढांचा",
  "Potential link: modular retorts and traceable processing infrastructure apply local innovation to small-scale industrial supply.": "संभावित संबंध: मॉड्यूलर रिटॉर्ट और पता लगाने योग्य प्रसंस्करण ढांचा छोटे स्तर की औद्योगिक आपूर्ति में स्थानीय नवाचार लागू करते हैं।",
  "SDG 12": "SDG 12",
  "Responsible consumption and production": "जिम्मेदार उपभोग और उत्पादन",
  "Potential link: converting agricultural residues into useful products may improve resource use and reduce unmanaged residue disposal.": "संभावित संबंध: कृषि अवशेषों को उपयोगी उत्पादों में बदलने से संसाधनों का बेहतर उपयोग और अव्यवस्थित निपटान में कमी आ सकती है।",
  "SDG 13": "SDG 13",
  "Climate action": "जलवायु कार्रवाई",
  "Potential link: avoiding open burning may reduce some emissions, subject to field measurement and full lifecycle accounting.": "संभावित संबंध: खुले में जलाने से बचने पर कुछ उत्सर्जन घट सकते हैं; इसकी पुष्टि के लिए क्षेत्रीय मापन और पूर्ण जीवन-चक्र लेखांकन आवश्यक है।",
  "Context": "संदर्भ",
  "Objectives": "उद्देश्य",
  "Methodology": "कार्यप्रणाली",
  "Data": "आंकड़े",
  "Economics": "अर्थशास्त्र",
  "Literature": "साहित्य",
  "Problem and response": "समस्या और समाधान",
  "Closing the residue-to-industrial-fuel loop": "अवशेष से औद्योगिक ईंधन तक का चक्र पूरा करना",
  "The ecological constraint": "पारिस्थितिक चुनौती",
  "Seasonal residue burning contributes aerosol loading, smog episodes and soil organic-carbon loss. Untreated residue also retains volatile alkali salts and chlorine that can accelerate slagging, fouling and corrosion in demanding thermal equipment.": "मौसमी अवशेष जलाने से वायुमंडलीय कण, धुंध और मिट्टी के जैविक कार्बन की हानि बढ़ती है। अनुपचारित अवशेषों में वाष्पशील क्षार लवण और क्लोरीन भी रह सकते हैं, जो उच्च तापीय उपकरणों में जमाव, परत बनने और क्षरण को तेज कर सकते हैं।",
  "The proposed system": "प्रस्तावित प्रणाली",
  "AgroLoop proposes village-cluster retorts that convert heterogeneous residues into bio-coal and pyroligneous acid. A digital supply chain coordinates farmers or FPOs, processing hubs and industrial buyers while preserving batch evidence.": "AgroLoop गांव-समूहों में ऐसे रिटॉर्ट प्रस्तावित करता है जो विभिन्न अवशेषों को बायो-कोल और पाइरोलिग्नियस एसिड में बदलते हैं। डिजिटल आपूर्ति श्रृंखला बैच का रिकॉर्ड सुरक्षित रखते हुए किसानों या FPO, प्रसंस्करण केंद्रों और औद्योगिक खरीदारों का समन्वय करती है।",
  "Village hub": "ग्राम केंद्र",
  "Supply and trace residue": "अवशेष की आपूर्ति और ट्रेसिंग",
  "Process and characterize": "प्रसंस्करण और विश्लेषण",
  "Require and accept fuel": "ईंधन की मांग और स्वीकृति",
  "Three coordinated objectives": "तीन समन्वित उद्देश्य",
  "Research design": "अनुसंधान रूपरेखा",
  "Thermochemical optimization": "ताप-रासायनिक अनुकूलन",
  "Calibrate mixed-residue devolatilization across 350–500°C to target bio-coal above 5,800 kcal/kg HHV while characterizing volatile alkali and chlorine behavior.": "350–500°C पर मिश्रित अवशेषों के वाष्पीकरण का अंशांकन करें; 5,800 kcal/kg से अधिक HHV वाले बायो-कोल का लक्ष्य रखें और वाष्पशील क्षार तथा क्लोरीन के व्यवहार का विश्लेषण करें।",
  "Experimental output: HHV, yield and ash chemistry": "प्रायोगिक परिणाम: HHV, उपज और राख की रासायनिक संरचना",
  "Decentralized retort design": "विकेन्द्रीकृत रिटॉर्ट डिज़ाइन",
  "Engineer a modular sealed batch retort with integrated syngas recirculation and condensate recovery, designed for low external fuel use during steady operation.": "एक मॉड्यूलर, बंद बैच रिटॉर्ट तैयार करें जिसमें सिं गैस पुनःपरिसंचरण और संघनित द्रव पुनर्प्राप्ति हो, ताकि स्थिर संचालन में बाहरी ईंधन कम लगे।",
  "Engineering output: 350–500°C operating envelope": "इंजीनियरिंग परिणाम: 350–500°C संचालन सीमा",
  "Supply-chain platform validation": "आपूर्ति-श्रृंखला मंच का सत्यापन",
  "Test batch verification, dynamic procurement, pricing, quality acceptance and MRV-style carbon estimation across the three participating groups.": "तीनों सहभागी समूहों में बैच सत्यापन, गतिशील खरीद, मूल्य निर्धारण, गुणवत्ता स्वीकृति और MRV-आधारित कार्बन अनुमान की जांच करें।",
  "Digital output: traceable lot and order records": "डिजिटल परिणाम: ट्रेस करने योग्य खेप और ऑर्डर रिकॉर्ड",
  "Technical methodology": "तकनीकी कार्यप्रणाली",
  "From residue collection to industrial lot": "अवशेष संग्रह से औद्योगिक खेप तक",
  "Feed moisture": "कच्चे माल की नमी",
  "Shred size": "कटे पदार्थ का आकार",
  "Ignition transition": "प्रज्वलन संक्रमण",
  "Residence time": "प्रक्रिया में रहने का समय",
  "Target HHV": "लक्ष्य HHV",
  "Analytical protocol": "विश्लेषण प्रोटोकॉल",
  "Data collection and candidate output profile": "आंकड़ा संग्रह और संभावित उत्पाद प्रोफ़ाइल",
  "Proximate composition, HHV, ash fusion, alkali and chlorine behavior, moisture and digital throughput are proposed for ASTM/ISO characterization.": "ASTM/ISO विश्लेषण के लिए निकटस्थ संरचना, HHV, राख गलन, क्षार और क्लोरीन व्यवहार, नमी तथा डिजिटल उत्पादन मापन प्रस्तावित हैं।",
  "Residue": "अवशेष",
  "Raw kcal/kg": "कच्चा kcal/kg",
  "Bio-coal HHV": "बायो-कोल HHV",
  "Char yield": "चार उपज",
  "Indicative slag/alkali note": "जमाव/क्षार संबंधी संकेत",
  "Energy density benchmark": "ऊर्जा घनत्व मानक",
  "Raw biomass average": "कच्चे बायोमास का औसत",
  "Densified pellets": "सघन पेलेट",
  "Fossil coal G12": "जीवाश्म कोयला G12",
  "AgroLoop bio-coal": "AgroLoop बायो-कोल",
  "Primary characterization methods": "प्रमुख विश्लेषण विधियां",
  "Solid fuel:": "ठोस ईंधन:",
  "proximate analysis, ultimate analysis, bomb-calorimeter HHV and ash fusion": "निकटस्थ और अंतिम विश्लेषण, बम कैलोरीमीटर HHV तथा राख गलन",
  "Fouling risk:": "जमाव का जोखिम:",
  "alkali index, chlorine and major ash chemistry": "क्षार सूचकांक, क्लोरीन और राख की प्रमुख रासायनिक संरचना",
  "Condensate:": "संघनित द्रव:",
  "pyroligneous acid yield and preliminary biostimulant evaluation": "पाइरोलिग्नियस एसिड उपज और प्रारंभिक जैव-उत्तेजक मूल्यांकन",
  "System evidence:": "प्रणाली साक्ष्य:",
  "input/output mass balance, temperature profile and residence time": "इनपुट/आउटपुट द्रव्यमान संतुलन, तापमान प्रोफ़ाइल और प्रक्रिया समय",
  "Techno-economic framework": "तकनीकी-आर्थिक रूपरेखा",
  "Reference 5 tonne/day hub": "5 टन/दिन का संदर्भ केंद्र",
  "Annual operating EBITDA": "वार्षिक परिचालन EBITDA",
  "Proposal assumption; to be recalculated from measured inputs and operating data.": "प्रस्ताव की धारणा; मापे गए इनपुट और संचालन आंकड़ों से दोबारा गणना आवश्यक।",
  "Capital payback": "पूंजी वापसी अवधि",
  "Reference model figure pending validation against capex, utilization and downtime.": "संदर्भ मॉडल का आंकड़ा; पूंजीगत लागत, उपयोग और बंद रहने के समय के आधार पर सत्यापन बाकी है।",
  "Net annual abatement": "वार्षिक शुद्ध उत्सर्जन कमी",
  "Estimated value only; not verified credits or an audited inventory result.": "केवल अनुमानित मूल्य; सत्यापित क्रेडिट या लेखापरीक्षित सूची परिणाम नहीं।",
  "ESTIMATED, NOT VERIFIED": "अनुमानित, सत्यापित नहीं",
  "Farmer economics": "किसान अर्थशास्त्र",
  "Proposed floor price:": "प्रस्तावित न्यूनतम मूल्य:",
  "of baled residue delivered to the local hub.": "स्थानीय केंद्र पर पहुंचाए गए गांठबद्ध अवशेष का।",
  "Pyroligneous acid": "पाइरोलिग्नियस एसिड",
  "Target co-condensate yield:": "लक्ष्य सह-संघनित द्रव उपज:",
  "of processed residue. Agricultural benefit remains to be evaluated experimentally.": "प्रसंस्कृत अवशेष का। कृषि लाभ का प्रयोगात्मक मूल्यांकन अभी बाकी है।",
  "State of the art": "वर्तमान शोध स्थिति",
  "Literature review and identified gaps": "साहित्य समीक्षा और पहचानी गई कमियां",
  "Autothermal carbonization and volatile alkali/chlorine removal from high-silica residues.": "उच्च-सिलिका अवशेषों से वाष्पशील क्षार/क्लोरीन हटाने के लिए ऑटोथर्मल कार्बनीकरण।",
  "Decentralized versus centralized biomass processing economics and logistics.": "विकेन्द्रीकृत और केंद्रीकृत बायोमास प्रसंस्करण की अर्थव्यवस्था और लॉजिस्टिक्स।",
  "Digital marketplace architectures for agricultural residue in emerging circular economies.": "उभरती चक्रीय अर्थव्यवस्थाओं में कृषि अवशेषों के लिए डिजिटल बाज़ार संरचनाएं।",
  "Operational research gap": "संचालन अनुसंधान की कमी",
  "Current literature lacks an integrated, low-capital thermal upgrading model combining in-situ alkali volatilization, modular retort operation and a digitally coordinated procurement system for fragmented smallholders and continuous industrial demand.": "वर्तमान साहित्य में ऐसा एकीकृत, कम-पूंजी वाला तापीय उन्नयन मॉडल नहीं है जो स्थल पर क्षार वाष्पीकरण, मॉड्यूलर रिटॉर्ट संचालन और छोटे किसानों तथा निरंतर औद्योगिक मांग के लिए डिजिटल खरीद प्रणाली को जोड़े।",
  "References": "संदर्भ",
  "Verification note:": "सत्यापन टिप्पणी:",
  "Verify citations and DOIs before academic submission.": "शैक्षणिक प्रस्तुति से पहले उद्धरणों और DOI की पुष्टि करें।",
  "Residue data and benchmarks": "अवशेष आंकड़े और मानक",
  "Raw biomass": "कच्चा बायोमास",
  "Hub economics calculator": "केंद्र अर्थशास्त्र कैलकुलेटर",
  "Processing": "प्रसंस्करण",
  "Farmer payout/day": "किसान भुगतान/दिन",
  "Bio-coal/day": "बायो-कोल/दिन",
  "Acid target/day": "एसिड लक्ष्य/दिन",
  "Outputs use ₹1,800–₹2,200 per tonne, the selected residue char yield and a 21 litres/tonne acid target.": "परिणामों में ₹1,800–₹2,200 प्रति टन, चुने गए अवशेष की चार उपज और 21 लीटर/टन एसिड लक्ष्य का उपयोग किया गया है।",
  "The five residues have a dynamically calculated raw-biomass mean of": "पांच अवशेषों का कच्चे बायोमास का गतिशील रूप से गणना किया गया औसत है",
  "kcal/kg. The separate proposal average of 3,450 kcal/kg is inconsistent and is not used here. Values are proposal-reported or targeted pending experimental verification.": "kcal/kg। प्रस्ताव में दिया गया 3,450 kcal/kg का अलग औसत इससे मेल नहीं खाता, इसलिए यहां उसका उपयोग नहीं है। प्रयोगात्मक सत्यापन तक मान प्रस्तावित या लक्ष्यित हैं।",
  "Marketplace": "बाज़ार",
  "Verified supply marketplace": "सत्यापित आपूर्ति बाज़ार",
  "Compare published bio-coal and pyroligneous-acid lots by quality, quantity and offer price.": "प्रकाशित बायो-कोल और पाइरोलिग्नियस एसिड खेपों की गुणवत्ता, मात्रा और प्रस्तावित कीमत की तुलना करें।",
  "Add or publish a lot": "खेप जोड़ें या प्रकाशित करें",
  "All products": "सभी उत्पाद",
  "Maximum price ₹/tonne": "अधिकतम कीमत ₹/टन",
  "No limit": "कोई सीमा नहीं",
  "Clear filters": "फ़िल्टर हटाएं",
  "published lots": "प्रकाशित खेपें",
  "All grades": "सभी ग्रेड",
  "Loading published lots…": "प्रकाशित खेपें लोड हो रही हैं…",
  "Offer price": "प्रस्तावित कीमत",
  "Available": "उपलब्ध",
  "Not applicable": "लागू नहीं",
  "Not reported": "रिपोर्ट नहीं किया गया",
  "View traceability": "ट्रेस विवरण देखें",
  "No published lots match": "कोई प्रकाशित खेप मेल नहीं खाती",
  "Clear one or more filters or publish a lot from the hub portal.": "एक या अधिक फ़िल्टर हटाएं या केंद्र पोर्टल से खेप प्रकाशित करें।",
  "Farmer residue offer": "किसान अवशेष प्रस्ताव",
  "Add the residue you want to sell. The hub will review quantity, moisture and collection details before confirming a purchase.": "बेचने के लिए अवशेष जोड़ें। खरीद की पुष्टि से पहले केंद्र मात्रा, नमी और संग्रह विवरण की समीक्षा करेगा।",
  "Profile": "प्रोफ़ाइल",
  "Save profile": "प्रोफ़ाइल सहेजें",
  "Nearest hubs": "निकटतम केंद्र",
  "No approved hubs have coordinates yet.": "अभी तक किसी स्वीकृत केंद्र के निर्देशांक उपलब्ध नहीं हैं।",
  "Create residue listing": "अवशेष सूची बनाएं",
  "Quantity (t)": "मात्रा (टन)",
  "Moisture %": "नमी %",
  "Bale or loose": "गांठबद्ध या खुला",
  "Baled": "गांठबद्ध",
  "Loose": "खुला",
  "Location": "स्थान",
  "Available from": "से उपलब्ध",
  "Available to": "तक उपलब्ध",
  "Create listing": "सूची बनाएं",
  "Listings": "सूचियां",
  "Quantity": "मात्रा",
  "Status": "स्थिति",
  "Action": "कार्रवाई",
  "Request pickup": "उठाव का अनुरोध",
  "No listings yet.": "अभी कोई सूची नहीं है।",
  "Hub operator portal": "केंद्र संचालक पोर्टल",
  "Intake": "आवक",
  "Batches": "बैच",
  "Residue intakes": "अवशेष आवक",
  "Farmer": "किसान",
  "Actions": "कार्रवाइयां",
  "Accept": "स्वीकार करें",
  "Reject": "अस्वीकार करें",
  "Schedule pickup": "उठाव तय करें",
  "Collected": "एकत्र किया",
  "Record weighed": "तौला हुआ दर्ज करें",
  "Mark paid": "भुगतान किया चिह्नित करें",
  "No intake listings.": "आवक की कोई सूची नहीं है।",
  "Peak temperature °C": "अधिकतम तापमान °C",
  "Autothermal transition °C": "ऑटोथर्मल संक्रमण °C",
  "Residence minutes": "प्रक्रिया अवधि (मिनट)",
  "Input kg": "इनपुट kg",
  "Bio-coal kg": "बायो-कोल kg",
  "Pyroligneous acid L": "पाइरोलिग्नियस एसिड L",
  "Create batch": "बैच बनाएं",
  "HHV kcal/kg": "HHV kcal/kg",
  "Ash %": "राख %",
  "Volatile matter %": "वाष्पशील पदार्थ %",
  "Fixed carbon %": "स्थिर कार्बन %",
  "Standard": "मानक",
  "Save quality test": "गुणवत्ता जांच सहेजें",
  "Publish lot": "खेप प्रकाशित करें",
  "Product": "उत्पाद",
  "Quantity kg": "मात्रा kg",
  "Price/tonne": "कीमत/टन",
  "Grade": "ग्रेड",
  "Industrial buyer portal": "औद्योगिक खरीदार पोर्टल",
  "Request a product quantity": "उत्पाद की मात्रा का अनुरोध करें",
  "Product lot": "उत्पाद खेप",
  "Select product": "उत्पाद चुनें",
  "Required quantity": "आवश्यक मात्रा",
  "Listed rate: ₹": "सूचीबद्ध दर: ₹",
  "Indicative value: ₹": "संकेतात्मक मूल्य: ₹",
  "Final price and taxes are confirmed by the hub after review.": "समीक्षा के बाद केंद्र अंतिम कीमत और करों की पुष्टि करेगा।",
  "Submit purchase request": "खरीद अनुरोध भेजें",
  "Send RFQ": "RFQ भेजें",
  "Orders": "ऑर्डर",
  "Lot": "खेप",
  "Place order": "ऑर्डर दें",
  "Mark delivered": "डिलीवर किया चिह्नित करें",
  "Accept delivery": "डिलीवरी स्वीकार करें",
  "No orders yet.": "अभी कोई ऑर्डर नहीं है।",
  "Public lot lookup": "सार्वजनिक खेप खोज",
  "Batch quality": "बैच गुणवत्ता",
  "Administration": "प्रशासन",
  "Users": "उपयोगकर्ता",
  "Role": "भूमिका",
  "Verify": "सत्यापित करें",
  "Reference data": "संदर्भ आंकड़े",
  "Save": "सहेजें",
  "Enquiries": "पूछताछ",
  "No enquiries.": "कोई पूछताछ नहीं है।",
  "Audit log": "ऑडिट लॉग",
  "Export CSV": "CSV निर्यात करें",
  "Procurement ledger": "खरीद बही",
  "Farmer purchases": "किसान खरीद",
  "Export Excel": "Excel निर्यात करें",
  "Total tonnes": "कुल टन",
  "Total payable": "कुल देय",
  "Paid": "भुगतान किया",
  "Balance due": "शेष देय",
  "Search": "खोजें",
  "Purchase no or farmer": "खरीद संख्या या किसान",
  "Payment": "भुगतान",
  "All statuses": "सभी स्थितियां",
  "New purchase": "नई खरीद",
  "Select farmer": "किसान चुनें",
  "Form": "रूप",
  "Gross kg": "कुल वजन kg",
  "Tare kg": "खाली वजन kg",
  "Impurity %": "अशुद्धि %",
  "Rate ₹/tonne": "दर ₹/टन",
  "Transport mode": "परिवहन का तरीका",
  "Hub pickup": "केंद्र से उठाव",
  "Farmer delivery": "किसान द्वारा डिलीवरी",
  "Distance km": "दूरी km",
  "Transport cost ₹": "परिवहन लागत ₹",
  "Loading cost ₹": "लोडिंग लागत ₹",
  "Tax %": "कर %",
  "Create draft": "मसौदा बनाएं",
  "Purchase records": "खरीद रिकॉर्ड",
  "Purchase": "खरीद",
  "Date": "तारीख",
  "Payable kg": "देय kg",
  "Net payable": "शुद्ध देय",
  "Confirm": "पुष्टि करें",
  "Pay": "भुगतान करें",
  "Receipt": "रसीद",
  "No purchase records match this view.": "इस दृश्य से मेल खाता कोई खरीद रिकॉर्ड नहीं है।",
  "Sales ledger": "बिक्री बही",
  "Customer sales": "ग्राहक बिक्री",
  "Sales value": "बिक्री मूल्य",
  "Receivable": "प्राप्य",
  "New customer": "नया ग्राहक",
  "Name": "नाम",
  "Industry": "उद्योग",
  "GSTIN": "GSTIN",
  "Address": "पता",
  "State": "राज्य",
  "Contact person": "संपर्क व्यक्ति",
  "Phone": "फोन",
  "Credit terms days": "उधार अवधि दिन",
  "Credit limit ₹": "उधार सीमा ₹",
  "Create customer": "ग्राहक बनाएं",
  "New sale": "नई बिक्री",
  "Select customer": "ग्राहक चुनें",
  "Select lot": "खेप चुनें",
  "Unit": "इकाई",
  "Litres": "लीटर",
  "Discount ₹": "छूट ₹",
  "Freight ₹": "माल ढुलाई ₹",
  "Other charges ₹": "अन्य शुल्क ₹",
  "Create sale draft": "बिक्री मसौदा बनाएं",
  "Sales records": "बिक्री रिकॉर्ड",
  "Sale": "बिक्री",
  "Customer": "ग्राहक",
  "Total": "कुल",
  "Balance": "शेष",
  "Invoice": "चालान",
  "No sales records match this view.": "इस दृश्य से मेल खाता कोई बिक्री रिकॉर्ड नहीं है।",
  "Inventory and reports": "भंडार और रिपोर्ट",
  "Residue stock": "अवशेष भंडार",
  "Stock kg": "भंडार kg",
  "No residue movements.": "अवशेष की कोई आवाजाही नहीं है।",
  "Product lot stock": "उत्पाद खेप भंडार",
  "Stock kg/L": "भंडार kg/L",
  "No product movements.": "उत्पाद की कोई आवाजाही नहीं है।",
  "Mass-balance report": "द्रव्यमान संतुलन रिपोर्ट",
  "Residue purchased": "खरीदे गए अवशेष",
  "Residue consumed": "उपयोग किए गए अवशेष",
  "Bio-coal produced": "बनाया गया बायो-कोल",
  "Yield": "उपज",
  "Bio-coal sold": "बेचा गया बायो-कोल",
  "Management estimate": "प्रबंधन अनुमान",
  "Net sales revenue: ₹": "शुद्ध बिक्री राजस्व: ₹",
  "Cost of goods sold (estimated): ₹": "बेची गई वस्तुओं की लागत (अनुमानित): ₹",
  "Cost of goods sold unavailable": "बेची गई वस्तुओं की लागत उपलब्ध नहीं",
  "Gross margin / (loss): ₹": "सकल मार्जिन / (हानि): ₹",
  "Gross margin unavailable: sales need valid batch output and purchase-cost data.": "सकल मार्जिन उपलब्ध नहीं: बिक्री के लिए सही बैच उत्पादन और खरीद लागत डेटा आवश्यक है।",
  "Estimated using hub-average residue costs and batch output.": "हब की औसत अवशेष लागत और बैच उत्पादन के आधार पर अनुमान।",
  "Receivables ageing": "प्राप्य राशि की आयु",
  "days": "दिन",
  "No ageing data.": "आयु संबंधी आंकड़े नहीं हैं।",
  "Loading…": "लोड हो रहा है…",
  "Toggle dark mode": "डार्क मोड बदलें",
  "Loading": "लोड हो रहा है",
  "SDG": "SDG",
  "SDGs": "SDG",
  "Sign in": "साइन इन करें",
  "Email": "ईमेल",
  "Password": "पासवर्ड",
  "Create account": "खाता बनाएं",
  "New account?": "नया खाता?",
  "Go to login": "लॉगिन पर जाएं",
  "Account created. Complete mock OTP verification after login.": "खाता बन गया। लॉगिन के बाद डेमो OTP सत्यापन पूरा करें।",
  "Demo accounts": "डेमो खाते",
  "FARMER": "किसान",
  "HUB_OPERATOR": "केंद्र संचालक",
  "INDUSTRIAL_BUYER": "औद्योगिक खरीदार",
  "Hub": "केंद्र",
  "Industrial buyer": "औद्योगिक खरीदार",
  "Farmer lots": "किसान खेप",
  "Ash": "राख",
  "HHV": "HHV",
  "Moisture": "नमी",
  "Batch:": "बैच:",
  "Hub:": "केंद्र:",
  "Quantity:": "मात्रा:",
  "GST %": "GST %",
  "PAN": "PAN",
  "A": "A",
  "B": "B",
  "C": "C",
  "BIO_COAL": "बायो-कोल",
  "PYROLIGNEOUS_ACID": "पाइरोलिग्नियस एसिड",
  "PENDING": "लंबित",
  "PARTIAL": "आंशिक",
  "PAID": "भुगतान किया",
  "DRAFT": "मसौदा",
  "CONFIRMED": "पुष्टि की गई",
  "QUOTED": "कोटेशन दिया गया",
  "ORDERED": "ऑर्डर किया गया",
  "DISPATCHED": "भेज दिया गया",
  "DELIVERED": "डिलीवर किया गया",
  "ACCEPTED": "स्वीकृत",
  "DISPUTED": "विवादित",
  "LISTED": "सूचीबद्ध",
  "HUB_ACCEPTED": "केंद्र ने स्वीकार किया",
  "REJECTED": "अस्वीकृत",
  "PICKUP_SCHEDULED": "उठाव तय किया गया",
  "COLLECTED": "एकत्र किया",
  "WEIGHED": "तौला गया",
  "Farmer 1": "किसान 1",
  "Farmer 2": "किसान 2",
  "Farmer 3": "किसान 3",
  "Paddy straw": "धान का पुआल",
  "Rice husk": "धान की भूसी",
  "Sugarcane bagasse": "गन्ने की खोई",
  "Arhar / gram stalks": "अरहर / चने के डंठल",
  "Arhar/gram stalks": "अरहर / चने के डंठल",
  "Corn cobs": "मक्के के भुट्टे",
  "Wheat straw": "गेहूं का पुआल",
  "sponge iron": "स्पंज आयरन",
  "cement": "सीमेंट",
  "steel re-rolling": "स्टील री-रोलिंग",
  "boiler": "बॉयलर",
  "captive power": "कैप्टिव पावर",
  "other": "अन्य",
  "Error": "त्रुटि",
  "Select an available product": "उपलब्ध उत्पाद चुनें",
  "Request failed": "अनुरोध विफल हुआ",
  "Bio-coal": "बायो-कोल",
  "kg / litres": "kg / लीटर",
  "Market": "बाज़ार",
  "PROPOSAL_REPORTED": "प्रस्ताव में बताया गया",
  "MODELLED": "मॉडल आधारित",
  "MEASURED": "मापा गया",
  "LITERATURE": "साहित्य स्रोत",
  "name": "नाम",
  "village": "गांव",
  "district": "जिला",
  "state": "राज्य",
  "landArea": "भूमि क्षेत्र",
  "fpoName": "FPO का नाम",
  "High volatile K vaporized; safe < 950°C": "अस्थिर K वाष्पीकृत; 950°C से कम सुरक्षित",
  "SiO₂ matrix stabilized; no ash sintering": "SiO₂ मैट्रिक्स स्थिर; राख का सिंटरिंग नहीं",
  "Low ash (< 3.5%)": "कम राख (< 3.5%)",
  "Dense fixed carbon": "सघन स्थिर कार्बन",
  "High mechanical strength": "उच्च यांत्रिक मजबूती",
  "Data pending": "आंकड़े लंबित",
  "Processing tonnes per day": "प्रतिदिन प्रसंस्करण टन",
  "No orders linked to this lot.": "इस खेप से कोई ऑर्डर जुड़ा नहीं है।",
  "UNPAID": "अवैतनिक",
  "DEMO": "डेमो",
  "Register": "पंजीकरण",
  "baled": "गांठबद्ध",
  "loose": "खुला",
  "t": "टन",
  "t/day": "टन/दिन",
  "km": "किमी",
  "per tonne": "प्रति टन",
  "/tonne": "/टन",
  "kcal/kg": "kcal/kg",
  "kg": "kg",
  "kg · ₹": "kg · ₹",
  "L": "L",
  "— char yield": "— चार उपज",
  "20–40 mm": "20–40 मिमी",
  "<15%": "<15%",
  ">5,800 kcal/kg": ">5,800 kcal/kg",
  "~280°C": "~280°C",
  "30–60 min": "30–60 मिनट",
  "₹22.0 lakh": "₹22.0 लाख",
  "1.4 years": "1.4 वर्ष",
  "1,850 t": "1,850 टन",
  "18–25 litres per tonne": "18–25 लीटर प्रति टन",
  "3,450*": "3,450*",
  "3,800": "3,800",
  "4,200": "4,200",
  "6,100": "6,100",
  "OBJ-1": "उद्देश्य-1",
  "OBJ-2": "उद्देश्य-2",
  "OBJ-3": "उद्देश्य-3",
  "Request submitted. Estimated purchase value: ₹": "अनुरोध भेजा गया। अनुमानित खरीद मूल्य: ₹",
  "High volatile K release; proposed safe condition <950°C": "उच्च वाष्पशील K उत्सर्जन; प्रस्तावित सुरक्षित स्थिति <950°C",
  "SiO₂ matrix stabilization; no ash sintering proposed": "SiO₂ मैट्रिक्स स्थिरीकरण; राख सिंटरिंग प्रस्तावित नहीं",
  "Low ash target <3.5%": "कम राख का लक्ष्य <3.5%",
  "Dense fixed-carbon target": "सघन स्थिर-कार्बन लक्ष्य",
  "High mechanical-strength target": "उच्च यांत्रिक मजबूती का लक्ष्य",
  "Source & aggregate": "स्रोत और एकत्रीकरण",
  "Rural residue clusters": "ग्रामीण अवशेष समूह",
  "Collect paddy or wheat straw, sugarcane bagasse, pulse stalks and corn cobs through farmers and FPO aggregation nodes.": "किसानों और FPO संग्रह केंद्रों के माध्यम से धान या गेहूं का पुआल, गन्ने की खोई, दलहन के डंठल और मक्के के भुट्टे एकत्र करें।",
  "Transparent origin and availability records": "पारदर्शी स्रोत और उपलब्धता रिकॉर्ड",
  "Precondition": "पूर्व-तैयारी",
  "Dry & size": "सुखाना और आकार देना",
  "Air-dry residue below 15% moisture and shred it to an approximately 20–40 mm particulate size.": "अवशेष को हवा में सुखाकर नमी 15% से कम करें और लगभग 20–40 मिमी आकार में काटें।",
  "Feedstock consistency before carbonization": "कार्बनीकरण से पहले कच्चे माल में एकरूपता",
  "Carbonize": "कार्बनीकरण",
  "Sealed batch retort": "बंद बैच रिटॉर्ट",
  "Use a sealed, double-jacketed retort. Initial ignition transitions to an autothermal stage at about 280°C.": "बंद, दोहरी परत वाले रिटॉर्ट का उपयोग करें। प्रारंभिक प्रज्वलन लगभग 280°C पर ऑटोथर्मल चरण में बदलता है।",
  "Calibration range: 350–500°C": "अंशांकन सीमा: 350–500°C",
  "Recirculate": "पुनःपरिसंचरण",
  "Syngas energy loop": "सिं गैस ऊर्जा चक्र",
  "Recirculate combustible CO, H₂ and CH₄ off-gases through the outer annulus to sustain the process without a continuous external fuel input.": "बाहरी ईंधन की निरंतर आपूर्ति के बिना प्रक्रिया चलाने के लिए ज्वलनशील CO, H₂ और CH₄ गैसों को बाहरी कुंडलाकार मार्ग से पुनःपरिसंचारित करें।",
  "30–60 minute residence window": "30–60 मिनट की प्रक्रिया अवधि",
  "Verify & trade": "सत्यापन और व्यापार",
  "Lot-based marketplace": "खेप-आधारित बाज़ार",
  "Characterize the solid and liquid outputs, assign batch quality data, generate a traceable lot code and publish the product to buyers.": "ठोस और तरल उत्पादों का विश्लेषण करें, बैच गुणवत्ता आंकड़े जोड़ें, ट्रेस करने योग्य खेप कोड बनाएं और उत्पाद खरीदारों के लिए प्रकाशित करें।",
  "Traceability from farmer lot to order": "किसान की खेप से ऑर्डर तक ट्रेसिंग",
  "Buyer request for quotation": "खरीदार द्वारा मूल्य प्रस्ताव अनुरोध",
  "Marketplace filters": "बाज़ार फ़िल्टर",
  "Payment amount in rupees": "भुगतान राशि (रुपये में)",
  "₹1,800–₹2,200 per tonne": "₹1,800–₹2,200 प्रति टन",
  "kcal/kg · Grade": "kcal/kg · ग्रेड",
  "VERIFIED": "सत्यापित",
  "VERIFICATION_PENDING": "सत्यापन लंबित",
  "REQUESTED": "अनुरोध किया गया",
  "PROCESSING": "प्रसंस्करण जारी",
  "Admin": "व्यवस्थापक",
  "Hub operator": "केंद्र संचालक",
  "Buyer": "खरीदार",
  "Profile saved": "प्रोफ़ाइल सहेजी गई",
  "Listing created": "सूची बनाई गई",
  "Pickup requested": "उठाव का अनुरोध भेजा गया",
  "Listing updated": "सूची अपडेट की गई",
  "Batch created": "बैच बनाया गया",
  "Quality test saved": "गुणवत्ता जांच सहेजी गई",
  "Lot published": "खेप प्रकाशित की गई",
  "Purchase draft created": "खरीद मसौदा बनाया गया",
  "Purchase confirmed and residue stock updated": "खरीद की पुष्टि हुई और अवशेष भंडार अपडेट हुआ",
  "Mock payment recorded": "डेमो भुगतान दर्ज हुआ",
  "Customer created": "ग्राहक बनाया गया",
  "Sale draft created": "बिक्री मसौदा बनाया गया",
  "Sale confirmed and lot stock updated": "बिक्री की पुष्टि हुई और खेप भंडार अपडेट हुआ",
  "RFQ sent": "RFQ भेजा गया",
  "My purchases": "मेरी खरीद",
  "Sign out": "साइन आउट",
  "Not authorised": "अनधिकृत",
  "Invoices and balance": "चालान और बकाया",
  "Open invoice": "चालान खोलें",
  "Stock overview": "भंडार का अवलोकन",
  "Bar chart of residue and product stock quantities": "अवशेष और उत्पाद भंडार का स्तंभ आलेख",
  "How it works": "यह कैसे काम करता है",
  "From field to fuel": "खेत से ईंधन तक",
  "Calibration range": "अंशांकन सीमा",
  "Reference hub capacity": "संदर्भ केंद्र क्षमता",
  "Notifications": "सूचनाएँ",
  "No new notifications": "कोई नई सूचना नहीं",
  "User menu": "उपयोगकर्ता मेनू",
  "Fill credentials": "लॉगिन विवरण भरें",
  "Illustrative image": "सांकेतिक चित्र",
  "Local residue.": "स्थानीय अवशेष।",
  "Lasting value.": "स्थायी मूल्य।",
  "AgroLoop workspace": "AgroLoop कार्यक्षेत्र",
  "kcal/kg target HHV": "kcal/kg लक्षित HHV",
  "Connect rural producers, processing hubs and industrial buyers.": "ग्रामीण उत्पादकों, प्रसंस्करण केंद्रों और औद्योगिक खरीदारों को जोड़ें।",
  "Fill the demo credentials for a guided walkthrough.": "मार्गदर्शित परिचय के लिए डेमो लॉगिन विवरण भरें।",
};

const LanguageContext = createContext<{ language: Language; setLanguage: (language: Language) => void }>({
  language: "en",
  setLanguage: () => undefined,
});
function useTranslation() {
  const { language } = useContext(LanguageContext);
  return (text: string): string => language === "hi" ? hindiTranslations[text] ?? text : text;
}
async function api(path: string, options: RequestInit = {}) {
  const response = await fetch(API + path, { credentials: "include", headers: { "Content-Type": "application/json", ...options.headers }, ...options });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message ?? "Request failed");
  return body;
}

function Provenance({ value = "PROPOSAL_REPORTED" }: { value?: string }) {
  const t = useTranslation();

  return <span className={`badge provenance ${value.toLowerCase()}`}>{t(value)}</span>;
}

function Layout({ children }: { children: React.ReactNode }) {
  const t = useTranslation();
  const [dark, setDark] = useState(() => window.localStorage.getItem("agroloop-theme") === "dark");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationError, setNotificationError] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const { language, setLanguage } = useContext(LanguageContext);
  const { me } = useMe();
  const navigate = useNavigate();
  useEffect(() => {
    if (!me || (me.role !== "ADMIN" && me.role !== "HUB_OPERATOR")) {
      setNotifications([]);
      setNotificationError("");
      return;
    }
    api("/notifications")
      .then(rows => {
        setNotifications(rows);
        setNotificationError("");
      })
      .catch(caught => setNotificationError(caught instanceof Error ? caught.message : "Could not load notifications"));
  }, [me?.id, me?.role]);
  const navItems = me ? [
    { label: "Research", to: "/research", roles: ["FARMER", "INDUSTRIAL_BUYER", "HUB_OPERATOR", "ADMIN"] },
    { label: "Materials", to: "/data", roles: ["FARMER", "INDUSTRIAL_BUYER", "HUB_OPERATOR", "ADMIN"] },
    { label: "Marketplace", to: "/marketplace", roles: ["INDUSTRIAL_BUYER", "HUB_OPERATOR", "ADMIN"] },
    { label: "Sell residue", to: "/farmer", roles: ["FARMER"] },
    { label: "My purchases", to: "/purchases", roles: ["FARMER", "HUB_OPERATOR", "ADMIN"] },
    { label: "Request material", to: "/buyer", roles: ["INDUSTRIAL_BUYER", "HUB_OPERATOR", "ADMIN"] },
    { label: "Hub", to: "/hub", roles: ["HUB_OPERATOR", "ADMIN"] },
    { label: "Procurement", to: "/procurement", roles: ["HUB_OPERATOR", "ADMIN"] },
    { label: "Sales", to: "/sales", roles: ["HUB_OPERATOR", "ADMIN"] },
    { label: "Inventory", to: "/inventory", roles: ["HUB_OPERATOR", "ADMIN"] },
    { label: "Administration", to: "/admin", roles: ["ADMIN"] },
  ].filter(item => item.roles.includes(me.role)) : [];
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    window.localStorage.setItem("agroloop-theme", dark ? "dark" : "light");
  }, [dark]);
  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
      navigate("/", { replace: true });
    } catch (caught) {
      setLogoutError(caught instanceof Error ? caught.message : "Could not sign out");
    }
  }
  return <><header className="app-header">
    <Link className="brand" to="/" aria-label="AgroLoop home"><span className="brand-mark" aria-hidden="true">A</span><span>AgroLoop</span></Link>
    <button className="mobile-menu-toggle" type="button" aria-expanded={drawerOpen} aria-controls="primary-navigation" onClick={() => setDrawerOpen(value => !value)}>{drawerOpen ? "Close" : "Menu"}</button>
    <nav id="primary-navigation" className={`primary-navigation${drawerOpen ? " is-open" : ""}`} aria-label="Main navigation">
      {navItems.map(item => <NavLink key={item.to} to={item.to} onClick={() => setDrawerOpen(false)}>{t(item.label)}</NavLink>)}
      {!me && <><NavLink to="/login" onClick={() => setDrawerOpen(false)}>{t("Sign in")}</NavLink><NavLink className="nav-register" to="/register" onClick={() => setDrawerOpen(false)}>{t("Register")}</NavLink></>}
    </nav>
    <div className="header-actions">
      {me && <span className="role-badge">{t(me.role.replaceAll("_", " "))}</span>}
      {me && <div className="header-popover-wrap"><button className="icon-button" type="button" aria-label={t("Notifications")} aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen(value => !value)}>🔔</button>{notificationsOpen && <div className="header-popover notification-popover" role="status">{notificationError ? <p className="error">{t(notificationError)}</p> : notifications.length ? notifications.map(notification => <article className="notification-item" key={notification.id}><strong>{t(notification.title)}</strong><p>{t(notification.body)}</p><small>{new Date(notification.createdAt).toLocaleString(language === "hi" ? "hi-IN" : "en-IN")}</small></article>) : <p>{t("No new notifications")}</p>}</div>}</div>}
      <button className="language-button" type="button" onClick={() => setLanguage(language === "en" ? "hi" : "en")} aria-label={language === "en" ? "Switch to Hindi" : "हिंदी में बदलें"}>{language === "en" ? "English / हिन्दी" : "हिन्दी / English"}</button>
      <button className="icon-button" type="button" onClick={() => setDark(value => !value)} aria-label={t("Toggle dark mode")}>{dark ? "☀" : "◐"}</button>
      {me && <div className="header-popover-wrap"><button className="avatar-button" type="button" aria-label={t("User menu")} aria-expanded={profileOpen} onClick={() => setProfileOpen(value => !value)}>{(me.name || me.email).slice(0, 1).toUpperCase()}</button>{profileOpen && <div className="header-popover user-popover"><strong>{me.name || me.role.replaceAll("_", " ")}</strong><span>{me.email}</span><Link to={me.role === "FARMER" ? "/farmer" : me.role === "INDUSTRIAL_BUYER" ? "/buyer" : me.role === "ADMIN" ? "/admin" : "/hub"} onClick={() => setProfileOpen(false)}>{t("Profile")}</Link><button type="button" onClick={logout}>{t("Sign out")}</button>{logoutError && <small className="error">{t(logoutError)}</small>}</div>}</div>}
    </div>
  </header>{children}</>;
}

function Home() {
  const t = useTranslation();
  const steps = [
    ["🌾", "Collect residue"], ["☀️", "Dry & prepare"], ["♨️", "Convert in a retort"], ["✓", "Verify quality"], ["↗", "Trade traceable lots"],
  ];
  return <Layout><main className="home-page">
    <section className="home-hero">
      <picture className="hero-picture">
        <source media="(max-width: 700px)" srcSet="/images/hero-home-mobile.webp" />
        <img src="/images/hero-home.webp" alt="" width="1376" height="768" loading="eager" fetchpriority="high" />
      </picture>
      <div className="hero-overlay" />
      <div className="hero-content"><p className="eyebrow">{t("Circular rural bioeconomy")}</p><h1>{t("Turning Residue Into Industrial Value")}</h1><p>{t("A traceable platform proposed for farmers, village processing hubs and industrial fuel buyers.")}</p><div className="hero-actions"><Link className="button" to="/login">{t("Sign in")}</Link><Link className="button secondary" to="/register">{t("Register")}</Link></div><small className="image-caption">{t("Illustrative image")}</small></div>
    </section>
    <section className="home-stats" aria-label="Project reference targets"><article><span>🌡</span><strong>350–500°C</strong><small>{t("Calibration range")}</small></article><article><span>⚡</span><strong>&gt;5,800</strong><small>{t("kcal/kg target HHV")}</small></article><article><span>🏭</span><strong>5 TPD</strong><small>{t("Reference hub capacity")}</small></article></section>
    <section className="how-it-works"><p className="eyebrow">{t("From field to fuel")}</p><h2>{t("How it works")}</h2><ol>{steps.map(([icon, label], index) => <li key={label}><span aria-hidden="true">{icon}</span><small>0{index + 1}</small><strong>{t(label)}</strong></li>)}</ol></section>
    <section className="grid-three cards"><article><h2>{t("Farmers & FPOs")}</h2><p>{t("Register residue, schedule collection and track earnings.")}</p></article><article><h2>{t("Processing hubs")}</h2><p>{t("Verify intake, batches, laboratory quality and published lots.")}</p></article><article><h2>{t("Industrial buyers")}</h2><p>{t("Browse quality-verified lots and manage delivery acceptance.")}</p></article></section>
  </main></Layout>;
}

function Research() {
  const t = useTranslation();

  const [step, setStep] = useState(0);
  const sdgGoals = [
    { number: 1, title: "No Poverty", color: "#e5243b", mapped: false },
    { number: 2, title: "Zero Hunger", color: "#dda63a", mapped: false },
    { number: 3, title: "Good Health and Well-being", color: "#4c9f38", mapped: false },
    { number: 4, title: "Quality Education", color: "#c5192d", mapped: false },
    { number: 5, title: "Gender Equality", color: "#ff3a21", mapped: false },
    { number: 6, title: "Clean Water and Sanitation", color: "#26bde2", mapped: false },
    { number: 7, title: "Affordable and clean energy", color: "#fcc30b", mapped: true },
    { number: 8, title: "Decent work and economic growth", color: "#a21942", mapped: true },
    { number: 9, title: "Industry, innovation and infrastructure", color: "#fd6925", mapped: true },
    { number: 10, title: "Reduced Inequalities", color: "#dd1367", mapped: false },
    { number: 11, title: "Sustainable Cities and Communities", color: "#fd9d24", mapped: false },
    { number: 12, title: "Responsible consumption and production", color: "#bf8b2e", mapped: true },
    { number: 13, title: "Climate action", color: "#3f7e44", mapped: true },
    { number: 14, title: "Life Below Water", color: "#0a97d9", mapped: false },
    { number: 15, title: "Life on Land", color: "#56c02b", mapped: false },
    { number: 16, title: "Peace, Justice and Strong Institutions", color: "#00689d", mapped: false },
    { number: 17, title: "Partnerships for the Goals", color: "#19486a", mapped: false },
  ];
  const processSteps = [
    { title: "Source & aggregate", subtitle: "Rural residue clusters", detail: "Collect paddy or wheat straw, sugarcane bagasse, pulse stalks and corn cobs through farmers and FPO aggregation nodes.", target: "Transparent origin and availability records" },
    { title: "Precondition", subtitle: "Dry & size", detail: "Air-dry residue below 15% moisture and shred it to an approximately 20–40 mm particulate size.", target: "Feedstock consistency before carbonization" },
    { title: "Carbonize", subtitle: "Sealed batch retort", detail: "Use a sealed, double-jacketed retort. Initial ignition transitions to an autothermal stage at about 280°C.", target: "Calibration range: 350–500°C" },
    { title: "Recirculate", subtitle: "Syngas energy loop", detail: "Recirculate combustible CO, H₂ and CH₄ off-gases through the outer annulus to sustain the process without a continuous external fuel input.", target: "30–60 minute residence window" },
    { title: "Verify & trade", subtitle: "Lot-based marketplace", detail: "Characterize the solid and liquid outputs, assign batch quality data, generate a traceable lot code and publish the product to buyers.", target: "Traceability from farmer lot to order" },
  ];
  const residueRows = [
    ["Paddy straw", "3,150", "5,820", "31.5%", "High volatile K release; proposed safe condition <950°C"],
    ["Rice husk", "3,380", "5,650", "34.0%", "SiO₂ matrix stabilization; no ash sintering proposed"],
    ["Sugarcane bagasse", "3,850", "6,180", "29.0%", "Low ash target <3.5%"],
    ["Arhar / gram stalks", "3,920", "6,350", "33.2%", "Dense fixed-carbon target"],
    ["Corn cobs", "4,050", "6,480", "30.8%", "High mechanical-strength target"],
  ];
  return <Layout><main className="research-page">
    <section className="research-hero"><div><p className="eyebrow">{t("Institutional research framework")}</p><h1 className="project-title">{t("A circular platform for residue valorization")}</h1><p>{t("AgroLoop studies how decentralized thermochemical conversion and a traceable three-sided marketplace can reduce open-burning pressure while supplying engineered industrial fuel.")}</p></div><aside className="research-summary"><span>{t("3 research objectives")}</span><span>{t("5 tonne/day reference hub")}</span><span>{t("350–500°C calibration range")}</span></aside></section>

    <nav className="research-nav" aria-label={t("Research page sections")}><a href="#context">{t("Context")}</a><a href="#objectives">{t("Objectives")}</a><a href="#methodology">{t("Methodology")}</a><a href="#data">{t("Data")}</a><a href="#economics">{t("Economics")}</a><a href="#literature">{t("Literature")}</a><a href="#sdgs">{t("SDGs")}</a></nav>

    <section className="research-section" id="context"><div className="section-heading"><span>{t("01")}</span><div><p className="eyebrow">{t("Problem and response")}</p><h2>{t("Closing the residue-to-industrial-fuel loop")}</h2></div></div><div className="grid-two"><article className="panel"><h3>{t("The ecological constraint")}</h3><p>{t("Seasonal residue burning contributes aerosol loading, smog episodes and soil organic-carbon loss. Untreated residue also retains volatile alkali salts and chlorine that can accelerate slagging, fouling and corrosion in demanding thermal equipment.")}</p></article><article className="panel"><h3>{t("The proposed system")}</h3><p>{t("AgroLoop proposes village-cluster retorts that convert heterogeneous residues into bio-coal and pyroligneous acid. A digital supply chain coordinates farmers or FPOs, processing hubs and industrial buyers while preserving batch evidence.")}</p></article></div><div className="supply-chain"><div><b>{t("Farmers & FPOs")}</b><small>{t("Supply and trace residue")}</small></div><i>{t("→")}</i><div><b>{t("Village hub")}</b><small>{t("Process and characterize")}</small></div><i>{t("→")}</i><div><b>{t("Industrial buyer")}</b><small>{t("Require and accept fuel")}</small></div></div></section>

    <section className="research-section" id="objectives"><div className="section-heading"><span>{t("02")}</span><div><p className="eyebrow">{t("Three coordinated objectives")}</p><h2>{t("Research design")}</h2></div></div><div className="objective-grid"><article><b>{t("OBJ-1")}</b><h3>{t("Thermochemical optimization")}</h3><p>{t("Calibrate mixed-residue devolatilization across 350–500°C to target bio-coal above 5,800 kcal/kg HHV while characterizing volatile alkali and chlorine behavior.")}</p><span>{t("Experimental output: HHV, yield and ash chemistry")}</span></article><article><b>{t("OBJ-2")}</b><h3>{t("Decentralized retort design")}</h3><p>{t("Engineer a modular sealed batch retort with integrated syngas recirculation and condensate recovery, designed for low external fuel use during steady operation.")}</p><span>{t("Engineering output: 350–500°C operating envelope")}</span></article><article><b>{t("OBJ-3")}</b><h3>{t("Supply-chain platform validation")}</h3><p>{t("Test batch verification, dynamic procurement, pricing, quality acceptance and MRV-style carbon estimation across the three participating groups.")}</p><span>{t("Digital output: traceable lot and order records")}</span></article></div></section>

    <section className="research-section" id="methodology"><div className="section-heading"><span>{t("03")}</span><div><p className="eyebrow">{t("Technical methodology")}</p><h2>{t("From residue collection to industrial lot")}</h2></div></div><div className="process-explorer"><div className="steps research-steps">{processSteps.map((item,index)=><button className={step===index?"active":""} onClick={()=>setStep(index)} key={item.title}><b>0{index+1}</b><span>{t(item.title)}</span></button>)}</div><article className="process-detail"><p className="eyebrow">{t(processSteps[step].subtitle)}</p><h3>{t(processSteps[step].title)}</h3><p>{t(processSteps[step].detail)}</p><div className="target-chip">{t(processSteps[step].target)}</div></article></div><div className="parameter-strip"><div><span>{t("Feed moisture")}</span><strong>{t("<15%")}</strong></div><div><span>{t("Shred size")}</span><strong>{t("20–40 mm")}</strong></div><div><span>{t("Ignition transition")}</span><strong>{t("~280°C")}</strong></div><div><span>{t("Residence time")}</span><strong>{t("30–60 min")}</strong></div><div><span>{t("Target HHV")}</span><strong>{t(">5,800 kcal/kg")}</strong></div></div></section>

    <figure className="process-visual-card"><picture><source media="(max-width: 700px)" srcSet="/images/process-loop-mobile.webp"/><img src="/images/process-loop.webp" alt="Five-step circular diagram: collect residue, precondition, carbonize, characterize, and trade traceable lots." width="1200" height="600" loading="lazy"/></picture><figcaption>Illustrative diagram</figcaption></figure>

    <section className="research-section" id="data"><div className="section-heading"><span>{t("04")}</span><div><p className="eyebrow">{t("Analytical protocol")}</p><h2>{t("Data collection and candidate output profile")}</h2></div></div><p className="section-intro">{t("Proximate composition, HHV, ash fusion, alkali and chlorine behavior, moisture and digital throughput are proposed for ASTM/ISO characterization.")}{" "}<Provenance value="PROPOSAL_REPORTED"/></p><div className="table-wrap"><table className="research-table"><thead><tr><th>{t("Residue")}</th><th>{t("Raw kcal/kg")}</th><th>{t("Bio-coal HHV")}</th><th>{t("Char yield")}</th><th>{t("Indicative slag/alkali note")}</th></tr></thead><tbody>{residueRows.map(row=><tr key={row[0]}>{row.map((cell,index)=><td key={cell} className={index===0?"residue-name":""}>{t(cell)}</td>)}</tr>)}</tbody></table></div><div className="grid-two evidence-grid"><article className="panel"><h3>{t("Energy density benchmark")}</h3><div className="research-bar"><span>{t("Raw biomass average")}</span><div><i style={{width:"53%"}} /></div><b>{t("3,450*")}</b></div><div className="research-bar"><span>{t("Densified pellets")}</span><div><i style={{width:"59%"}} /></div><b>{t("3,800")}</b></div><div className="research-bar"><span>{t("Fossil coal G12")}</span><div><i style={{width:"65%"}} /></div><b>{t("4,200")}</b></div><div className="research-bar"><span>{t("AgroLoop bio-coal")}</span><div><i style={{width:"94%"}} /></div><b>{t("6,100")}</b></div><p className="footnote">{t("*The proposal average differs from the mean of the five listed residue values (approximately 3,670 kcal/kg). The website calculates the residue mean dynamically rather than presenting 3,450 as a measured mean.")}</p></article><article className="panel"><h3>{t("Primary characterization methods")}</h3><ul className="method-list"><li><b>{t("Solid fuel:")}</b> {" "}{t("proximate analysis, ultimate analysis, bomb-calorimeter HHV and ash fusion")}</li><li><b>{t("Fouling risk:")}</b> {" "}{t("alkali index, chlorine and major ash chemistry")}</li><li><b>{t("Condensate:")}</b> {" "}{t("pyroligneous acid yield and preliminary biostimulant evaluation")}</li><li><b>{t("System evidence:")}</b> {" "}{t("input/output mass balance, temperature profile and residence time")}</li></ul></article></div></section>

    <section className="research-section" id="economics"><div className="section-heading"><span>{t("05")}</span><div><p className="eyebrow">{t("Techno-economic framework")}</p><h2>{t("Reference 5 tonne/day hub")}</h2></div></div><div className="economics-grid"><article><b>{t("₹22.0 lakh")}</b><h3>{t("Annual operating EBITDA")}</h3><p>{t("Proposal assumption; to be recalculated from measured inputs and operating data.")}</p><Provenance value="PROPOSAL_REPORTED"/></article><article><b>{t("1.4 years")}</b><h3>{t("Capital payback")}</h3><p>{t("Reference model figure pending validation against capex, utilization and downtime.")}</p><Provenance value="MODELLED"/></article><article><b>{t("1,850 t")}</b><h3>{t("Net annual abatement")}</h3><p>{t("Estimated value only; not verified credits or an audited inventory result.")}</p><span className="badge modelled">{t("ESTIMATED, NOT VERIFIED")}</span></article></div><div className="grid-two"><article className="panel"><h3>{t("Farmer economics")}</h3><p>{t("Proposed floor price:")}{" "}<strong>{t("₹1,800–₹2,200 per tonne")}</strong> {" "}{t("of baled residue delivered to the local hub.")}</p></article><article className="panel"><h3>{t("Pyroligneous acid")}</h3><p>{t("Target co-condensate yield:")}{" "}<strong>{t("18–25 litres per tonne")}</strong> {" "}{t("of processed residue. Agricultural benefit remains to be evaluated experimentally.")}</p></article></div></section>

    <section className="research-section" id="literature"><div className="section-heading"><span>{t("06")}</span><div><p className="eyebrow">{t("State of the art")}</p><h2>{t("Literature review and identified gaps")}</h2></div></div><div className="literature-grid"><article><span className="lit-year">{t("2021")}</span><h3>{t("Tripathi et al.")}</h3><p>{t("Autothermal carbonization and volatile alkali/chlorine removal from high-silica residues.")}</p><small>{t("Bioresource Technology")}</small></article><article><span className="lit-year">{t("2022")}</span><h3>{t("Kumar & Patel")}</h3><p>{t("Decentralized versus centralized biomass processing economics and logistics.")}</p><small>{t("Renewable and Sustainable Energy Reviews")}</small></article><article><span className="lit-year">{t("2023")}</span><h3>{t("Singh, Sharma & Verma")}</h3><p>{t("Digital marketplace architectures for agricultural residue in emerging circular economies.")}</p><small>{t("Journal of Cleaner Production")}</small></article></div><div className="gap-panel"><h3>{t("Operational research gap")}</h3><p>{t("Current literature lacks an integrated, low-capital thermal upgrading model combining in-situ alkali volatilization, modular retort operation and a digitally coordinated procurement system for fragmented smallholders and continuous industrial demand.")}</p></div><div className="references"><h3>{t("References")}</h3><ol><li>{t("Kumar, R., & Patel, V. (2022). “Logistics modeling and techno-economic optimization of decentralized versus centralized biomass processing units.”")}{" "}<em>{t("Renewable and Sustainable Energy Reviews")}</em>{t(", 154, 111832.")}</li><li>{t("Singh, A., Sharma, M., & Verma, P. (2023). “Digital marketplace architectures for agricultural residue valorization in emerging circular economies.”")}{" "}<em>{t("Journal of Cleaner Production")}</em>{t(", 388, 135980.")}</li><li>{t("Tripathi, M., Sahu, J. N., & Ganesan, P. (2021). “Effect of autothermal carbonization on the removal of volatile alkali salts and chlorine from high-silica rice residues.”")}{" "}<em>{t("Bioresource Technology")}</em>{t(", 321, 124485.")}</li><li>{t("Ministry of Power, Government of India. (2023).")}{" "}<em>{t("Revised Policy for Biomass Utilization for Power Generation through Co-firing in Coal Based Thermal Power Plants")}</em>{t(". SAMARTH Mission.")}</li></ol><p className="footnote"><strong>{t("Verification note:")}</strong> {" "}{t("Verify citations and DOIs before academic submission.")}</p></div></section>
    <section className="research-section sdg-section" id="sdgs" aria-labelledby="sdg-heading">
      <div className="section-heading"><span>{t("SDG")}</span><div><p className="eyebrow">{t("Potential SDG contributions")}</p><h2 id="sdg-heading">{t("The 17 Sustainable Development Goals")}</h2></div></div>
      <p className="sdg-overview-intro">{t("The UN numbers its goals from 1 to 17. The highlighted goals are the ones with a plausible connection to this proposal; the others are not claimed as aligned.")}</p>
      <ol className="sdg-overview" aria-label={t("All 17 Sustainable Development Goals")}>
        {sdgGoals.map(goal => <li className={`sdg-overview-card${goal.mapped ? " is-mapped" : ""}`} aria-label={`${t("SDG")} ${goal.number}: ${t(goal.title)}. ${t(goal.mapped ? "Potential link identified" : "No direct link identified in the current proposal")}`} key={goal.number}>
          <span className="sdg-overview-number" style={{ backgroundColor: goal.color }}>{goal.number}</span>
          <div><strong>{t(goal.title)}</strong>{goal.mapped && <small>{t("Potential link identified")}</small>}</div>
        </li>)}
      </ol>
      <p className="sdg-legend"><span><i />{t("Potential link identified")}</span><span>{t("No direct link identified in the current proposal")}</span></p>
      <h3 className="sdg-detail-heading">{t("Potential SDG contributions")}</h3>
      <p className="sdg-disclaimer">{t("These links describe the project's intended contribution. They are not verified SDG outcomes or certification; measured lifecycle and social data are required.")}</p>
      <p className="sdg-source"><a href="https://sdgs.un.org/goals" target="_blank" rel="noreferrer">{t("View official UN SDG targets")}</a></p>
      <div className="sdg-grid">
        <article className="sdg-card sdg-7"><b>{t("7")}</b><div><h4>{t("SDG 7")}{t(":")}{" "}{t("Affordable and clean energy")}</h4><small className="sdg-targets">{t("Potential target alignment:")} 7.2</small><p>{t("Potential link: locally produced bio-coal may provide an alternative fuel when biomass is sustainably sourced and lifecycle emissions are demonstrated.")}</p></div></article>
        <article className="sdg-card sdg-8"><b>{t("8")}</b><div><h4>{t("SDG 8")}{t(":")}{" "}{t("Decent work and economic growth")}</h4><small className="sdg-targets">{t("Potential target alignment:")} 8.3</small><p>{t("Potential link: organized residue collection and village processing could create rural market access and livelihood opportunities.")}</p></div></article>
        <article className="sdg-card sdg-9"><b>{t("9")}</b><div><h4>{t("SDG 9")}{t(":")}{" "}{t("Industry, innovation and infrastructure")}</h4><small className="sdg-targets">{t("Potential target alignment:")} 9.4, 9.5</small><p>{t("Potential link: modular retorts and traceable processing infrastructure apply local innovation to small-scale industrial supply.")}</p></div></article>
        <article className="sdg-card sdg-12"><b>{t("12")}</b><div><h4>{t("SDG 12")}{t(":")}{" "}{t("Responsible consumption and production")}</h4><small className="sdg-targets">{t("Potential target alignment:")} 12.2, 12.5</small><p>{t("Potential link: converting agricultural residues into useful products may improve resource use and reduce unmanaged residue disposal.")}</p></div></article>
        <article className="sdg-card sdg-13"><b>{t("13")}</b><div><h4>{t("SDG 13")}{t(":")}{" "}{t("Climate action")}</h4><small className="sdg-targets">{t("Potential target alignment:")} 13.2</small><p>{t("Potential link: avoiding open burning may reduce some emissions, subject to field measurement and full lifecycle accounting.")}</p></div></article>
      </div>
    </section>
  </main></Layout>;
}

function DataPage() {
  const t = useTranslation();

  const [rows, setRows] = useState<any[]>([]);
  const [benchmarks, setBenchmarks] = useState<any[]>([]);
  const [selected, setSelected] = useState("");
  const [tpd, setTpd] = useState(5);
  useEffect(() => {
    const residueFallback = [
      {id:"demo-paddy",name:"Paddy straw",rawHhv:3150,bioCoalHhv:5820,charYieldPct:31.5,note:"High volatile K vaporized; safe < 950°C",provenance:"PROPOSAL_REPORTED"},
      {id:"demo-rice",name:"Rice husk",rawHhv:3380,bioCoalHhv:5650,charYieldPct:34,note:"SiO₂ matrix stabilized; no ash sintering",provenance:"PROPOSAL_REPORTED"},
      {id:"demo-bagasse",name:"Sugarcane bagasse",rawHhv:3850,bioCoalHhv:6180,charYieldPct:29,note:"Low ash (< 3.5%)",provenance:"PROPOSAL_REPORTED"},
      {id:"demo-pulses",name:"Arhar/gram stalks",rawHhv:3920,bioCoalHhv:6350,charYieldPct:33.2,note:"Dense fixed carbon",provenance:"PROPOSAL_REPORTED"},
      {id:"demo-corn",name:"Corn cobs",rawHhv:4050,bioCoalHhv:6480,charYieldPct:30.8,note:"High mechanical strength",provenance:"PROPOSAL_REPORTED"},
      {id:"demo-wheat",name:"Wheat straw",rawHhv:null,bioCoalHhv:null,charYieldPct:null,note:"Data pending",provenance:"PROPOSAL_REPORTED",dataPending:true},
    ];
    const benchmarkFallback = [
      {id:"demo-pellets",name:"Densified pellets",hhvKcalKg:3800,provenance:"PROPOSAL_REPORTED"},
      {id:"demo-coal",name:"Fossil coal G12",hhvKcalKg:4200,provenance:"PROPOSAL_REPORTED"},
      {id:"demo-biocoal",name:"AgroLoop bio-coal",hhvKcalKg:6100,provenance:"PROPOSAL_REPORTED"},
    ];
    Promise.all([
      api("/public/residue-types").catch(()=>residueFallback),
      api("/public/fuel-benchmarks").catch(()=>benchmarkFallback),
    ]).then(([r,b])=>{
      const residueRows = r?.length?r:residueFallback;
      const benchmarkRows = b?.length?b:benchmarkFallback;
      setRows(residueRows);
      setBenchmarks(benchmarkRows);
      setSelected(residueRows[0]?.id ?? "");
    });
  },[]);
  const residue = rows.find(r=>r.id===selected);
  const rawValues = rows.map(r=>r.rawHhv).filter((v):v is number=>typeof v==="number");
  const mean = rawValues.length ? rawValues.reduce((a,b)=>a+b,0)/rawValues.length : 0;
  const payoutLow = tpd*1800/1000*1000;
  const payoutHigh = tpd*2200/1000*1000;
  const referenceCharYield: Record<string, number> = {
    "Paddy straw": 31.5,
    "Rice husk": 34,
    "Sugarcane bagasse": 29,
    "Arhar/gram stalks": 33.2,
    "Corn cobs": 30.8,
  };
  const normalizedResidueName = String(residue?.name ?? "").trim().toLowerCase();
  const normalizedCharYield = Object.entries(referenceCharYield).find(([name]) =>
    name.toLowerCase() === normalizedResidueName
  )?.[1];
  const yieldPct = normalizedCharYield ?? residue?.charYieldPct ?? 31.5;
  return <Layout><main className="page"><h1>{t("Residue data and benchmarks")}</h1><div className="toolbar"><label>{t("Residue")}<select value={selected} onChange={e=>setSelected(e.target.value)}>{rows.map(r=><option value={r.id} key={r.id}>{t(r.name)}</option>)}</select></label></div>{residue && <div className="grid-two"><section className="panel"><h2>{t(residue.name)} <Provenance value={residue.provenance}/></h2><div className="bar-row"><span>{t("Raw biomass")}</span><div className="bar"><i style={{width:`${(residue.rawHhv??0)/6500*100}%`}} /></div><strong>{residue.rawHhv??t("Data pending")} {" "}{t("kcal/kg")}</strong></div>{benchmarks.map(b=><div className="bar-row" key={b.id}><span>{t(b.name)}</span><div className="bar"><i style={{width:`${b.hhvKcalKg/6500*100}%`}} /></div><strong>{b.hhvKcalKg} {" "}{t("kcal/kg")}</strong></div>)}{residue.note && <p>{t(residue.note)}</p>}</section><section className="panel"><h2>{t("Hub economics calculator")}</h2>  <label>{t("Processing")}{" "}<strong>{tpd} {" "}{t("t/day")}</strong><input aria-label={t("Processing tonnes per day")} type="range" min="1" max="10" value={tpd} onChange={e=>setTpd(Number(e.target.value))} onInput={e=>setTpd(Number((e.target as HTMLInputElement).value))}/></label><div className="metrics"><p>{t("Farmer payout/day")}<strong>{t("₹")}{payoutLow.toLocaleString("en-IN")}{t("–₹")}{payoutHigh.toLocaleString("en-IN")}</strong></p><p>{t("Bio-coal/day")}<strong data-testid="bio-coal-output">{Math.round(tpd*1000*yieldPct/100).toLocaleString("en-IN")} {" "}{t("kg")}</strong></p><p>{t("Acid target/day")}<strong>{Math.round(tpd*1000*0.021).toLocaleString()} {" "}{t("L")}</strong></p></div><p className="footnote">{t("Outputs use ₹1,800–₹2,200 per tonne, the selected residue char yield and a 21 litres/tonne acid target.")}</p></section></div>}<p className="footnote">{t("The five residues have a dynamically calculated raw-biomass mean of")}{" "}{Math.round(mean).toLocaleString()} {" "}{t("kcal/kg. The separate proposal average of 3,450 kcal/kg is inconsistent and is not used here. Values are proposal-reported or targeted pending experimental verification.")}</p></main></Layout>;
}

function Login() {
  const t = useTranslation();
  const [email, setEmail] = useState(() => window.localStorage.getItem("agroloop-remember-email") ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(() => Boolean(window.localStorage.getItem("agroloop-remember-email")));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const nav = useNavigate();
  const location = useLocation();
  const demoAccounts: Array<[string, string, string]> = [
    ["Hub operator", "hub@agroloop.demo", "Hub@12345"],
    ["Farmer", "farmer@agroloop.demo", "Farmer@12345"],
    ["Industrial buyer", "buyer@agroloop.demo", "Buyer@12345"],
    ["Administrator", "admin@agroloop.demo", "Admin@12345"],
  ];
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const result = await api("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      if (remember) window.localStorage.setItem("agroloop-remember-email", email);
      else window.localStorage.removeItem("agroloop-remember-email");
      const requestedPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
      nav(requestedPath || (result.user.role === "FARMER" ? "/farmer" : result.user.role === "HUB_OPERATOR" ? "/hub" : result.user.role === "INDUSTRIAL_BUYER" ? "/buyer" : "/admin"), { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign in. Try again.");
    } finally {
      setSubmitting(false);
    }
  }
  return <Layout><main className="login-page">
    <aside className="login-visual">
      <picture className="hero-picture"><source media="(max-width: 700px)" srcSet="/images/hero-home-mobile.webp"/><img src="/images/hero-home.webp" alt="" width="1376" height="768" loading="eager" fetchpriority="high"/></picture>
      <div className="hero-overlay"/><div className="login-visual-copy"><p className="eyebrow">{t("AgroLoop workspace")}</p><h1>{t("Local residue.")}<br/>{t("Lasting value.")}</h1><p>{t("Connect rural producers, processing hubs and industrial buyers.")}</p><small className="image-caption">{t("Illustrative image")}</small></div>
    </aside>
    <section className="login-content"><form className="panel login-card" onSubmit={submit}><p className="eyebrow">{t("Welcome back")}</p><h2>{t("Sign in")}</h2><p>{t("Use your AgroLoop account to continue.")}</p>
      {error && <p className="error" role="alert">{t(error)}</p>}
      <label>{t("Email")}<input type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required/></label>
      <label>{t("Password")}<span className="password-field"><input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required/><button type="button" className="show-password" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button></span></label>
      <label className="remember-label"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)}/>{t("Remember me (email only)")}</label>
      <button className="button login-submit" type="submit" disabled={submitting}>{submitting ? t("Signing in…") : t("Sign in")}</button>
      <p className="login-register">{t("New account?")}{" "}<Link to="/register">{t("Register")}</Link></p>
    </form>
    {SHOW_DEMO_ACCOUNTS && <section className="panel demo-logins"><h2>{t("Demo accounts")}</h2><p>{t("Fill the demo credentials for a guided walkthrough.")}</p>{demoAccounts.map(([role, demoEmail, demoPassword])=><button type="button" key={demoEmail} onClick={() => { setEmail(demoEmail); setPassword(demoPassword); setError(""); }}><b>{t(role)}</b><span>{demoEmail}</span><small>{t("Fill credentials")}</small></button>)}</section>}
    </section>
  </main></Layout>;
}

function Register() {
  const t = useTranslation();

  const [form,setForm]=useState({email:"",password:"",role:"FARMER",phone:""}); const [done,setDone]=useState(false); const [error,setError]=useState("");
  async function submit(e:React.FormEvent){e.preventDefault();try{await api("/auth/register",{method:"POST",body:JSON.stringify(form)});setDone(true)}catch(e:any){setError(e.message)}}
  return <Layout><main className="narrow"><form className="panel" onSubmit={submit}><h1>{t("Register")}</h1>{done?<><p>{t("Account created. Complete mock OTP verification after login.")}</p><Link className="button" to="/login">{t("Go to login")}</Link></>:<> {error&&<p className="error">{t(error)}</p>}<label>{t("Email")}<input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} required/></label><label>{t("Phone")}<input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label><label>{t("Password")}<input type="password" minLength={8} value={form.password} onChange={e=>setForm({...form,password:e.target.value})} required/></label><label>{t("Role")}<select value={form.role} onChange={e=>setForm({...form,role:e.target.value})}><option value="FARMER">{t("FARMER")}</option><option value="INDUSTRIAL_BUYER">{t("INDUSTRIAL_BUYER")}</option></select></label><button className="button">{t("Create account")}</button></>}</form></main></Layout>;
}

function useMe(enabled = true) {
  const [me,setMe]=useState<any>(null); const [loading,setLoading]=useState(true);
  useEffect(()=>{
    if (!enabled) {
      setMe(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    api("/auth/me").then(setMe).catch(()=>setMe(null)).finally(()=>setLoading(false));
  },[enabled]);
  return {me,loading};
}
function RoleGuard({ roles, children }: { roles: AppRole[]; children: React.ReactNode }) {
  const { me, loading } = useMe();
  const location = useLocation();
  if (loading) return <Layout><main className="page"><div className="skeleton-line"/></main></Layout>;
  if (!me) return <Navigate to="/login" replace state={{ from: location }}/>;
  if (!roles.includes(me.role)) return <Navigate to="/not-authorised" replace state={{ from: location }}/>;
  return <>{children}</>;
}
function NotAuthorised() {
  return <Layout><main className="page"><section className="panel not-authorised"><p className="eyebrow">403</p><h1>Not authorised</h1><p>Your account does not have permission to open this page.</p><Link className="button" to="/">Back to home</Link></section></main></Layout>;
}

function Farmer() {
  const t = useTranslation();

  const [profile,setProfile]=useState<any>(null); const [listings,setListings]=useState<any[]>([]);const [types,setTypes]=useState<any[]>([]);const [hubs,setHubs]=useState<any[]>([]);const [msg,setMsg]=useState("");const [form,setForm]=useState({residueTypeId:"",quantityT:"",moisturePct:"",baleOrLoose:"baled",locationText:"",availableFrom:"",availableTo:""});
  function load(){Promise.all([api("/farmer/profile").catch(()=>null),api("/farmer/listings"),api("/public/residue-types"),api("/farmer/hubs").catch(()=>[])]).then(([p,l,t,h])=>{setProfile(p);setListings(l);setTypes(t);setHubs(h);setForm(f=>({...f,residueTypeId:f.residueTypeId||t[0]?.id||""}))}).catch(e=>setMsg(t(e.message)))}
  useEffect(load,[]);
  async function saveProfile(e:React.FormEvent){e.preventDefault();const fd=new FormData(e.target as HTMLFormElement);try{await api("/farmer/profile",{method:"PUT",body:JSON.stringify(Object.fromEntries(fd.entries()))});setMsg("Profile saved")}catch(e:any){setMsg(t(e.message))}}
  async function createListing(e:React.FormEvent){e.preventDefault();try{await api("/farmer/listings",{method:"POST",body:JSON.stringify({...form,quantityT:Number(form.quantityT),moisturePct:Number(form.moisturePct),availableFrom:new Date(form.availableFrom).toISOString(),availableTo:new Date(form.availableTo).toISOString()})});setMsg("Listing created");load()}catch(e:any){setMsg(t(e.message))}}
  async function pickup(id:string){try{await api(`/farmer/listings/${id}/pickup`,{method:"POST",body:JSON.stringify({mode:"PICKUP"})});setMsg("Pickup requested");load()}catch(e:any){setMsg(t(e.message))}}
  return <main className="page"><h1>{t("Farmer residue offer")}</h1><p>{t("Add the residue you want to sell. The hub will review quantity, moisture and collection details before confirming a purchase.")}</p>{msg&&<p className="notice">{t(msg)}</p>}<div className="grid-two"><form className="panel" onSubmit={saveProfile}><h2>{t("Profile")}</h2>{["name","village","district","state","landArea","fpoName"].map(name=><label key={name}>{t(name)}<input name={name} defaultValue={(profile&&profile[name])??""} type={name==="landArea"?"number":"text"} step="0.1"/></label>)}<button className="button">{t("Save profile")}</button></form><section className="panel"><h2>{t("Nearest hubs")}</h2>{hubs.length?hubs.map(h=><p key={h.id}>{t(h.name)} {" "}{t("—")}{" "}{h.distanceKm.toFixed(1)} {" "}{t("km")}</p>):<p>{t("No approved hubs have coordinates yet.")}</p>}</section></div><form className="panel" onSubmit={createListing}><h2>{t("Create residue listing")}</h2><div className="grid-three"><label>{t("Residue")}<select value={form.residueTypeId} onChange={e=>setForm({...form,residueTypeId:e.target.value})}>{types.map(type=><option key={type.id} value={type.id}>{t(type.name)}</option>)}</select></label><label>{t("Quantity (t)")}<input type="number" step="0.1" value={form.quantityT} onChange={e=>setForm({...form,quantityT:e.target.value})} required/></label><label>{t("Moisture %")}<input type="number" value={form.moisturePct} onChange={e=>setForm({...form,moisturePct:e.target.value})} required/></label><label>{t("Bale or loose")}<select value={form.baleOrLoose} onChange={e=>setForm({...form,baleOrLoose:e.target.value})}><option value="baled">{t("baled")}</option><option value="loose">{t("loose")}</option></select></label><label>{t("Location")}<input value={form.locationText} onChange={e=>setForm({...form,locationText:e.target.value})} required/></label><label>{t("Available from")}<input type="date" value={form.availableFrom} onChange={e=>setForm({...form,availableFrom:e.target.value})} required/></label><label>{t("Available to")}<input type="date" value={form.availableTo} onChange={e=>setForm({...form,availableTo:e.target.value})} required/></label></div><button className="button">{t("Create listing")}</button></form><section className="panel"><h2>{t("Listings")}</h2>{listings.length?<table><thead><tr><th>{t("Residue")}</th><th>{t("Quantity")}</th><th>{t("Status")}</th><th>{t("Action")}</th></tr></thead><tbody>{listings.map(l=><tr key={l.id}><td>{t(l.residueType?.name)}</td><td>{l.quantityT} {" "}{t("t")}</td><td>{t(l.status)}</td><td>{l.status==="LISTED"&&<button onClick={()=>pickup(l.id)}>{t("Request pickup")}</button>}</td></tr>)}</tbody></table>:<p>{t("No listings yet.")}</p>}</section></main>;
}

function FarmerPurchases() {
  const t = useTranslation();
  const { me } = useMe();
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    api("/procurement/purchases")
      .then(data => setRows(data.rows ?? []))
      .catch(caught => setError(caught instanceof Error ? caught.message : "Could not load purchase records"));
  }, []);
  return <Layout><main className="page">
    <p className="eyebrow">{me?.role === "FARMER" ? "My records" : "Farmer records"}</p><h1>{t("My purchases")}</h1>
    <section className="panel ledger-table"><h2>{t("Purchase records")}</h2>{error ? <p className="error" role="alert">{t(error)}</p> : rows.length ? <table><thead><tr>{me?.role !== "FARMER" && <th>{t("Farmer")}</th>}<th>{t("Purchase")}</th><th>{t("Residue")}</th><th>{t("Payable kg")}</th><th>{t("Net payable")}</th><th>{t("Paid")}</th><th>{t("Balance due")}</th><th>{t("Status")}</th><th>{t("Receipt")}</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}>{me?.role !== "FARMER" && <td>{row.farmerNameSnapshot}</td>}<td>{row.purchaseNo}</td><td>{t(row.residueType?.name ?? "")}</td><td>{Number(row.payableWeightKg).toLocaleString("en-IN")}</td><td>₹{(row.netPayablePaisa / 100).toLocaleString("en-IN")}</td><td>₹{(row.amountPaidPaisa / 100).toLocaleString("en-IN")}</td><td>₹{(row.balanceDuePaisa / 100).toLocaleString("en-IN")}</td><td><span className={`status-badge status-${String(row.paymentStatus).toLowerCase()}`}>{t(row.paymentStatus)}</span></td><td><a href={`${API}/procurement/purchases/${row.id}/receipt`} target="_blank" rel="noreferrer">{t("Open receipt")}</a></td></tr>)}</tbody></table> : <div className="empty-state"><span aria-hidden="true">🌾</span><p>{t("No purchase records yet.")}</p></div>}</section>
  </main></Layout>;
}

function Hub() {
  const t = useTranslation();

  const [listings,setListings]=useState<any[]>([]);const [batches,setBatches]=useState<any[]>([]);const [dashboard,setDashboard]=useState<any>(null);const [msg,setMsg]=useState("");
  function load(){Promise.all([
    api("/hub/listings"),
    api("/batches"),
    api("/hub/dashboard"),
  ]).then(([l,b,d])=>{setListings(l);setBatches(b);setDashboard(d)}).catch(e=>setMsg(t(e.message)))}
  useEffect(load,[]);
  async function status(id:string,next:string){try{await api(`/hub/listings/${id}/status`,{method:"POST",body:JSON.stringify({status:next})});setMsg("Listing updated");load()}catch(e:any){setMsg(t(e.message))}}
  async function createBatch(e:React.FormEvent){e.preventDefault();const f=new FormData(e.target as HTMLFormElement);const body:any=Object.fromEntries(f.entries());for(const k of ["peakTemperatureC","autothermalTempC","residenceMin","inputKg","outputBioCoalKg","pyroligneousAcidL"])body[k]=Number(body[k]);try{await api("/batches",{method:"POST",body:JSON.stringify(body)});setMsg("Batch created");load()}catch(e:any){setMsg(t(e.message))}}
  async function quality(id:string,e:React.FormEvent){e.preventDefault();const f=new FormData(e.target as HTMLFormElement);const body:any=Object.fromEntries(f.entries());for(const k of ["hhvKcalKg","moisturePct","ashPct","volatileMatterPct","fixedCarbonPct"])if(body[k])body[k]=Number(body[k]);try{await api(`/batches/${id}/quality`,{method:"POST",body:JSON.stringify(body)});setMsg("Quality test saved");load()}catch(e:any){setMsg(t(e.message))}}
  async function publish(id:string,e:React.FormEvent){e.preventDefault();const f=new FormData(e.target as HTMLFormElement);const body:any=Object.fromEntries(f.entries());body.quantityKg=Number(body.quantityKg);body.pricePerT=Number(body.pricePerT);if(body.hhvKcalKg)body.hhvKcalKg=Number(body.hhvKcalKg);try{await api(`/batches/${id}/lot`,{method:"POST",body:JSON.stringify(body)});setMsg("Lot published");load()}catch(e:any){setMsg(t(e.message))}}
  return <main className="page"><h1>{t("Hub operator portal")}</h1>{msg&&<p className="notice">{t(msg)}</p>}{dashboard&&<div className="metrics"><p>{t("Intake")}<strong>{dashboard.intakeKg} {" "}{t("kg")}</strong></p><p>{t("Batches")}<strong>{dashboard.batches}</strong></p><p>{t("Inventory")}<strong>{dashboard.inventoryKg} {" "}{t("kg")}</strong></p></div>}<section className="panel"><h2>{t("Residue intakes")}</h2>{listings.length?<table><thead><tr><th>{t("Farmer")}</th><th>{t("Residue")}</th><th>{t("Status")}</th><th>{t("Actions")}</th></tr></thead><tbody>{listings.map(l=><tr key={l.id}><td>{t(l.farmer?.name)}</td><td>{t(l.residueType?.name)}</td><td>{t(l.status)}</td><td>{l.status==="LISTED"&&<><button onClick={()=>status(l.id,"HUB_ACCEPTED")}>{t("Accept")}</button> <button onClick={()=>status(l.id,"REJECTED")}>{t("Reject")}</button></>}{l.status==="HUB_ACCEPTED"&&<button onClick={()=>status(l.id,"PICKUP_SCHEDULED")}>{t("Schedule pickup")}</button>}{l.status==="PICKUP_SCHEDULED"&&<button onClick={()=>status(l.id,"COLLECTED")}>{t("Collected")}</button>}{l.status==="COLLECTED"&&<button onClick={()=>status(l.id,"WEIGHED")}>{t("Record weighed")}</button>}{l.status==="WEIGHED"&&<button onClick={()=>status(l.id,"PAID")}>{t("Mark paid")}</button>}</td></tr>)}</tbody></table>:<p>{t("No intake listings.")}</p>}</section><form className="panel" onSubmit={createBatch}><h2>{t("Create batch")}</h2><div className="grid-three">{[["peakTemperatureC","Peak temperature °C"],["autothermalTempC","Autothermal transition °C"],["residenceMin","Residence minutes"],["inputKg","Input kg"],["outputBioCoalKg","Bio-coal kg"],["pyroligneousAcidL","Pyroligneous acid L"]].map(([n,label])=><label key={n}>{t(label)}<input name={n} type="number" required/></label>)}</div><button className="button">{t("Create batch")}</button></form><section className="panel"><h2>{t("Batches")}</h2>{batches.map(b=><details key={b.id}><summary>{b.code} {" "}{t("— char yield")}{" "}{b.charYieldPct?.toFixed?.(1)??"pending"}{t("%")}</summary><form onSubmit={e=>quality(b.id,e)}><div className="grid-three">{[["hhvKcalKg","HHV kcal/kg"],["moisturePct","Moisture %"],["ashPct","Ash %"],["volatileMatterPct","Volatile matter %"],["fixedCarbonPct","Fixed carbon %"]].map(([n,l])=><label key={n}>{l}<input name={n} type="number" step="0.01" required/></label>)}<label>{t("Standard")}<input name="testStandard"/></label></div><button className="button">{t("Save quality test")}</button></form><form onSubmit={e=>publish(b.id,e)}><h3>{t("Publish lot")}</h3><div className="grid-three"><label>{t("Product")}<select name="productType"><option value="BIO_COAL">{t("BIO_COAL")}</option><option value="PYROLIGNEOUS_ACID">{t("PYROLIGNEOUS_ACID")}</option></select></label><label>{t("Quantity kg")}<input name="quantityKg" type="number" required/></label><label>{t("Price/tonne")}<input name="pricePerT" type="number" required/></label><label>{t("HHV")}<input name="hhvKcalKg" type="number"/></label><label>{t("Grade")}<input name="grade"/></label></div><button className="button">{t("Publish lot")}</button></form></details>)}</section></main>;
}

function Procurement() {
  const t = useTranslation();

  const [rows,setRows]=useState<any[]>([]);
  const [totals,setTotals]=useState<any>({});
  const [types,setTypes]=useState<any[]>([]);
  const [farmers,setFarmers]=useState<any[]>([]);
  const [msg,setMsg]=useState("");
  const [search,setSearch]=useState("");
  const [paymentStatus,setPaymentStatus]=useState("");
  function load(){Promise.all([
    api(`/procurement/purchases?search=${encodeURIComponent(search)}${paymentStatus?`&paymentStatus=${paymentStatus}`:""}`),
    api("/public/residue-types"),
    api("/farmer/profiles"),
  ]).then(([data,residueTypes,farmerProfiles])=>{setRows(data.rows);setTotals(data.totals);setTypes(residueTypes);setFarmers(farmerProfiles)}).catch(e=>setMsg(t(e.message)))}
  useEffect(load,[search,paymentStatus]);
  async function createPurchase(e:React.FormEvent){e.preventDefault();const f=new FormData(e.target as HTMLFormElement);const data:any=Object.fromEntries(f.entries());for(const key of ["grossWeightKg","tareWeightKg","moisturePct","impurityPct","ratePerTonne","distanceKm","transportCost","loadingCost","taxPercent"])data[key]=Number(data[key]);try{await api("/procurement/purchases",{method:"POST",body:JSON.stringify(data)});setMsg("Purchase draft created");load()}catch(e:any){setMsg(t(e.message))}}
  async function confirm(id:string){try{await api(`/procurement/purchases/${id}/confirm`,{method:"POST"});setMsg("Purchase confirmed and residue stock updated");load()}catch(e:any){setMsg(t(e.message))}}
  async function pay(id:string){const amount=window.prompt(t("Payment amount in rupees"),"");if(!amount)return;try{await api(`/procurement/purchases/${id}/payments`,{method:"POST",body:JSON.stringify({amount:Number(amount),method:"UPI",referenceNo:"MOCK-"+Date.now()})});setMsg("Mock payment recorded");load()}catch(e:any){setMsg(t(e.message))}}
  return <main className="page ledger-page"><div className="ledger-header"><div><p className="eyebrow">{t("Procurement ledger")}</p><h1>{t("Farmer purchases")}</h1></div><a className="button" href={`${API}/procurement/export?format=xls`} target="_blank">{t("Export Excel")}</a></div>{msg&&<p className="notice">{t(msg)}</p>}<div className="metrics ledger-totals"><p>{t("Total tonnes")}<strong>{(totals.tonnes??0).toFixed(3)}</strong></p><p>{t("Total payable")}<strong>{t("₹")}{((totals.amountPaisa??0)/100).toLocaleString("en-IN")}</strong></p><p>{t("Paid")}<strong>{t("₹")}{((totals.paidPaisa??0)/100).toLocaleString("en-IN")}</strong></p><p>{t("Balance due")}<strong>{t("₹")}{((totals.duePaisa??0)/100).toLocaleString("en-IN")}</strong></p></div><section className="ledger-toolbar"><label>{t("Search")}<input value={search} onChange={e=>setSearch(e.target.value)} placeholder={t("Purchase no or farmer")}/></label><label>{t("Payment")}<select value={paymentStatus} onChange={e=>setPaymentStatus(e.target.value)}><option value="">{t("All statuses")}</option><option value="PENDING">{t("PENDING")}</option><option value="PARTIAL">{t("PARTIAL")}</option><option value="PAID">{t("PAID")}</option></select></label></section><details className="panel new-ledger-record"><summary>{t("New purchase")}</summary><form onSubmit={createPurchase}><div className="grid-three"><label>{t("Farmer")}<select name="farmerId" required><option value="">{t("Select farmer")}</option>{farmers.map((farmer:any)=><option key={farmer.id} value={farmer.id}>{t(farmer.name)}</option>)}</select></label><label>{t("Residue")}<select name="residueTypeId" required>{types.map((type:any)=><option key={type.id} value={type.id}>{t(type.name)}</option>)}</select></label><label>{t("Form")}<select name="form"><option value="baled">{t("Baled")}</option><option value="loose">{t("Loose")}</option></select></label><label>{t("Gross kg")}<input name="grossWeightKg" type="number" required/></label><label>{t("Tare kg")}<input name="tareWeightKg" type="number" required/></label><label>{t("Moisture %")}<input name="moisturePct" type="number" step="0.01" required/></label><label>{t("Impurity %")}<input name="impurityPct" type="number" step="0.01" required/></label><label>{t("Rate ₹/tonne")}<input name="ratePerTonne" type="number" step="0.01" required/></label><label>{t("Transport mode")}<select name="transportMode"><option value="HUB_PICKUP">{t("Hub pickup")}</option><option value="FARMER_DELIVERY">{t("Farmer delivery")}</option></select></label><label>{t("Distance km")}<input name="distanceKm" type="number" defaultValue="0"/></label><label>{t("Transport cost ₹")}<input name="transportCost" type="number" defaultValue="0"/></label><label>{t("Loading cost ₹")}<input name="loadingCost" type="number" defaultValue="0"/></label><label>{t("Tax %")}<input name="taxPercent" type="number" defaultValue="0"/></label></div><button className="button">{t("Create draft")}</button></form></details><section className="panel ledger-table"><h2>{t("Purchase records")}</h2>{rows.length?<table><thead><tr><th>{t("Purchase")}</th><th>{t("Date")}</th><th>{t("Farmer")}</th><th>{t("Residue")}</th><th>{t("Payable kg")}</th><th>{t("Net payable")}</th><th>{t("Status")}</th><th>{t("Actions")}</th></tr></thead><tbody>{rows.map((row:any)=><tr key={row.id}><td>{row.purchaseNo}</td><td>{new Date(row.purchaseDate).toLocaleDateString("en-IN")}</td><td>{t(row.farmerNameSnapshot)}</td><td>{t(row.residueType?.name)}</td><td>{Number(row.payableWeightKg).toLocaleString("en-IN")}</td><td>{t("₹")}{(row.netPayablePaisa/100).toLocaleString("en-IN")}</td><td>{t(row.status)} {" "}{t("/")}{" "}{t(row.paymentStatus)}</td><td>{row.status==="DRAFT"&&<button onClick={()=>confirm(row.id)}>{t("Confirm")}</button>} {row.status==="CONFIRMED"&&row.balanceDuePaisa>0&&<button onClick={()=>pay(row.id)}>{t("Pay")}</button>} <a href={`${API}/procurement/purchases/${row.id}/receipt`} target="_blank">{t("Receipt")}</a></td></tr>)}</tbody></table>:<p>{t("No purchase records match this view.")}</p>}</section></main>;
}

function SalesLedger() {
  const t = useTranslation();

  const [rows,setRows]=useState<any[]>([]);
  const [totals,setTotals]=useState<any>({});
  const [customers,setCustomers]=useState<any[]>([]);
  const [lots,setLots]=useState<any[]>([]);
  const [msg,setMsg]=useState("");
  function load(){Promise.all([
    api("/sales"),
    api("/sales/customers"),
    api("/marketplace/lots"),
  ]).then(([sales,customerRows,lotRows])=>{setRows(sales.rows);setTotals(sales.totals);setCustomers(customerRows);setLots(lotRows)}).catch(e=>setMsg(t(e.message)))}
  useEffect(load,[]);
  async function createCustomer(e:React.FormEvent){e.preventDefault();const f=new FormData(e.target as HTMLFormElement);const data:any=Object.fromEntries(f.entries());data.creditTermsDays=Number(data.creditTermsDays||30);data.creditLimit=Number(data.creditLimit||0);try{await api("/sales/customers",{method:"POST",body:JSON.stringify(data)});setMsg("Customer created");load()}catch(e:any){setMsg(t(e.message))}}
  async function createSale(e:React.FormEvent){e.preventDefault();const f=new FormData(e.target as HTMLFormElement);const data:any=Object.fromEntries(f.entries());const quantity=Number(data.quantity);const ratePerTonne=Number(data.ratePerTonne);try{await api("/sales",{method:"POST",body:JSON.stringify({customerId:data.customerId,gstPercent:Number(data.gstPercent||5),discount:Number(data.discount||0),freight:Number(data.freight||0),otherCharges:Number(data.otherCharges||0),items:[{lotId:data.lotId,quantity,unit:data.unit,ratePerTonne}]})});setMsg("Sale draft created");load()}catch(e:any){setMsg(t(e.message))}}
  async function confirm(id:string){try{await api(`/sales/${id}/confirm`,{method:"POST"});setMsg("Sale confirmed and lot stock updated");load()}catch(e:any){setMsg(t(e.message))}}
  async function payment(id:string){const amount=window.prompt(t("Payment amount in rupees"),"");if(!amount)return;try{await api(`/sales/${id}/payments`,{method:"POST",body:JSON.stringify({amount:Number(amount),method:"UPI",referenceNo:"MOCK-"+Date.now()})});setMsg("Mock payment recorded");load()}catch(e:any){setMsg(t(e.message))}}
  return <main className="page ledger-page"><div className="ledger-header"><div><p className="eyebrow">{t("Sales ledger")}</p><h1>{t("Customer sales")}</h1></div><a className="button" href={`${API}/sales/export?format=xls`} target="_blank">{t("Export Excel")}</a></div>{msg&&<p className="notice">{t(msg)}</p>}<div className="metrics ledger-totals"><p>{t("Sales value")}<strong>{t("₹")}{((totals.amountPaisa??0)/100).toLocaleString("en-IN")}</strong></p><p>{t("Paid")}<strong>{t("₹")}{((totals.paidPaisa??0)/100).toLocaleString("en-IN")}</strong></p><p>{t("Receivable")}<strong>{t("₹")}{((totals.duePaisa??0)/100).toLocaleString("en-IN")}</strong></p></div><div className="grid-two"><details className="panel new-ledger-record"><summary>{t("New customer")}</summary><form onSubmit={createCustomer}><label>{t("Name")}<input name="name" required/></label><label>{t("Industry")}<select name="industryType"><option value="sponge iron">{t("sponge iron")}</option><option value="cement">{t("cement")}</option><option value="steel re-rolling">{t("steel re-rolling")}</option><option value="boiler">{t("boiler")}</option><option value="captive power">{t("captive power")}</option><option value="other">{t("other")}</option></select></label><label>{t("GSTIN")}<input name="gstin"/></label><label>{t("PAN")}<input name="pan"/></label><label>{t("Address")}<input name="address"/></label><label>{t("State")}<input name="state"/></label><label>{t("Contact person")}<input name="contactPerson"/></label><label>{t("Phone")}<input name="phone"/></label><label>{t("Email")}<input name="email" type="email"/></label><label>{t("Credit terms days")}<input name="creditTermsDays" type="number" defaultValue="30"/></label><label>{t("Credit limit ₹")}<input name="creditLimit" type="number" defaultValue="0"/></label><button className="button">{t("Create customer")}</button></form></details><details className="panel new-ledger-record"><summary>{t("New sale")}</summary><form onSubmit={createSale}><label>{t("Customer")}<select name="customerId" required><option value="">{t("Select customer")}</option>{customers.map((customer:any)=><option key={customer.id} value={customer.id}>{t(customer.name)}</option>)}</select></label><label>{t("Product lot")}<select name="lotId" required><option value="">{t("Select lot")}</option>{lots.map((lot:any)=><option key={lot.id} value={lot.id}>{lot.code} {" "}{t("—")}{" "}{lot.quantityKg} {" "}{t("kg")}</option>)}</select></label><label>{t("Unit")}<select name="unit"><option value="kg">{t("kg")}</option><option value="L">{t("Litres")}</option></select></label><label>{t("Quantity")}<input name="quantity" type="number" required/></label><label>{t("Rate ₹/tonne")}<input name="ratePerTonne" type="number" required/></label><label>{t("GST %")}<input name="gstPercent" type="number" defaultValue="5"/></label><label>{t("Discount ₹")}<input name="discount" type="number" defaultValue="0"/></label><label>{t("Freight ₹")}<input name="freight" type="number" defaultValue="0"/></label><label>{t("Other charges ₹")}<input name="otherCharges" type="number" defaultValue="0"/></label><button className="button">{t("Create sale draft")}</button></form></details></div><section className="panel ledger-table"><h2>{t("Sales records")}</h2>{rows.length?<table><thead><tr><th>{t("Sale")}</th><th>{t("Customer")}</th><th>{t("Date")}</th><th>{t("Total")}</th><th>{t("Paid")}</th><th>{t("Balance")}</th><th>{t("Status")}</th><th>{t("Actions")}</th></tr></thead><tbody>{rows.map((row:any)=><tr key={row.id}><td>{row.saleNo}</td><td>{t(row.customer?.name)}</td><td>{new Date(row.saleDate).toLocaleDateString("en-IN")}</td><td>{t("₹")}{(row.totalAmountPaisa/100).toLocaleString("en-IN")}</td><td>{t("₹")}{(row.amountPaidPaisa/100).toLocaleString("en-IN")}</td><td>{t("₹")}{(row.balanceDuePaisa/100).toLocaleString("en-IN")}</td><td>{t(row.status)} {" "}{t("/")}{" "}{t(row.deliveryStatus)} {" "}{t("/")}{" "}{t(row.paymentStatus)}</td><td>{row.status==="DRAFT"&&<button onClick={()=>confirm(row.id)}>{t("Confirm")}</button>} {row.status==="CONFIRMED"&&row.balanceDuePaisa>0&&<button onClick={()=>payment(row.id)}>{t("Pay")}</button>} <a href={`${API}/sales/${row.id}/invoice`} target="_blank">{t("Invoice")}</a></td></tr>)}</tbody></table>:<p>{t("No sales records match this view.")}</p>}</section></main>;
}

function InventoryAndReports() {
  const t = useTranslation();
  const [inventory, setInventory] = useState<any>({ residue: [], productLots: [], movements: [] });
  const [mass, setMass] = useState<any>(null);
  const [profit, setProfit] = useState<any>(null);
  const [ageing, setAgeing] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const stockChartData = [
    ...inventory.residue.map((row: any) => ({ name: t(row.name), quantity: row.quantityKg })),
    ...inventory.productLots.map((row: any) => ({ name: row.code, quantity: row.quantityKg })),
  ];
  useEffect(() => {
    Promise.all([
      api("/inventory"),
      api("/reports/mass-balance"),
      api("/reports/profit"),
      api("/reports/ageing"),
    ]).then(([i, m, p, a]) => {
      setInventory(i);
      setMass(m);
      setProfit(p);
      setAgeing(a);
    }).catch(e => setMsg(t(e.message)));
  }, []);

  const formatRupees = (paisa: number) => (paisa / 100).toLocaleString("en-IN");
  return <main className="page">
    <h1>{t("Inventory and reports")}</h1>
    {msg && <p className="notice">{t(msg)}</p>}
    <div className="grid-two">
      <section className="panel">
        <h2>{t("Residue stock")}</h2>
        {inventory.residue.length ? <table>
          <thead><tr><th>{t("Residue")}</th><th>{t("Stock kg")}</th></tr></thead>
          <tbody>{inventory.residue.map((row: any) => <tr key={row.residueTypeId}>
            <td>{t(row.name)}</td><td>{row.quantityKg.toLocaleString("en-IN")}</td>
          </tr>)}</tbody>
        </table> : <p>{t("No residue movements.")}</p>}
      </section>
      <section className="panel">
        <h2>{t("Product lot stock")}</h2>
        {inventory.productLots.length ? <table>
          <thead><tr><th>{t("Lot")}</th><th>{t("Stock kg/L")}</th></tr></thead>
          <tbody>{inventory.productLots.map((row: any) => <tr key={row.lotId}>
            <td>{row.code}</td><td>{row.quantityKg.toLocaleString("en-IN")}</td>
          </tr>)}</tbody>
        </table> : <p>{t("No product movements.")}</p>}
      </section>
    </div>
    {stockChartData.length > 0 && <section className="panel stock-chart">
      <h2>{t("Stock overview")}</h2>
      <div role="img" aria-label={t("Bar chart of residue and product stock quantities")}>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={stockChartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#d7d1b5" />
            <XAxis dataKey="name" tick={{ fill: "currentColor", fontSize: 11 }} interval={0} angle={-18} textAnchor="end" height={56} />
            <YAxis tick={{ fill: "currentColor", fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="quantity" name={t("Stock kg")} fill="#183f32" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>}
    {mass && <section className="panel">
      <h2>{t("Mass-balance report")}</h2>
      <div className="metrics">
        <p>{t("Residue purchased")}<strong>{(mass.residuePurchasedKg / 1000).toFixed(3)} {t("t")}</strong></p>
        <p>{t("Residue consumed")}<strong>{(mass.residueConsumedKg / 1000).toFixed(3)} {t("t")}</strong></p>
        <p>{t("Bio-coal produced")}<strong>{(mass.bioCoalProducedKg / 1000).toFixed(3)} {t("t")}</strong></p>
        <p>{t("Yield")}<strong>{mass.yieldPct.toFixed(1)}{t("%")}</strong></p>
        <p>{t("Bio-coal sold")}<strong>{(mass.bioCoalSoldKg / 1000).toFixed(3)} {t("t")}</strong></p>
      </div>
    </section>}
    <div className="grid-two">
      {profit && <section className="panel">
        <h2>{t("Management estimate")}</h2>
        <p>{t("Net sales revenue: ₹")}{formatRupees(profit.salesRevenuePaisa)}</p>
        <p>{profit.costOfGoodsSoldPaisa === null
          ? t("Cost of goods sold unavailable")
          : <>{t("Cost of goods sold (estimated): ₹")}{formatRupees(profit.costOfGoodsSoldPaisa)}</>}</p>
        <p><strong>{profit.grossMarginPaisa === null
          ? t("Gross margin unavailable: sales need valid batch output and purchase-cost data.")
          : <>{t("Gross margin / (loss): ₹")}{formatRupees(profit.grossMarginPaisa)}</>}</strong></p>
        <small>{t("Estimated using hub-average residue costs and batch output.")}</small>
      </section>}
      <section className="panel">
        <h2>{t("Receivables ageing")}</h2>
        {ageing ? <div className="metrics">{Object.entries(ageing.buckets).map(([bucket, value]) => <p key={bucket}>
          {bucket} {t("days")}<strong>{t("₹")}{(Number(value) / 100).toLocaleString("en-IN")}</strong>
        </p>)}</div> : <p>{t("No ageing data.")}</p>}
      </section>
    </div>
  </main>;
}

function Marketplace() {
  const t = useTranslation();
  const { me } = useMe();
  const [lots,setLots]=useState<any[]>([]);const [grade,setGrade]=useState("");
  const [productType,setProductType]=useState("");
  const [maxPrice,setMaxPrice]=useState("");
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  useEffect(()=>{
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (grade) params.set("grade",grade);
    if (productType) params.set("productType",productType);
    if (maxPrice) params.set("maxPrice",maxPrice);
    api("/marketplace/lots"+(params.size?`?${params}`:""))
      .then(rows=>setLots(rows))
      .catch(caught=>{setLots([]);setError(caught instanceof Error?caught.message:"Could not load marketplace lots")})
      .finally(()=>setLoading(false));
  },[grade,productType,maxPrice]);
  function clearFilters(){setGrade("");setProductType("");setMaxPrice("")}
  return <Layout><main className="marketplace-page">
    <section className="marketplace-header"><div><p className="eyebrow">{t("Verified supply marketplace")}</p><h1>{t("Marketplace")}</h1><p>{t("Compare published bio-coal and pyroligneous-acid lots by quality, quantity and offer price.")}</p></div>{(me?.role === "HUB_OPERATOR" || me?.role === "ADMIN") && <Link className="button" to="/hub">{t("Add or publish a lot")}</Link>}</section>
    <section className="marketplace-filters" aria-label={t("Marketplace filters")}>
      <label>{t("Grade")}<select value={grade} onChange={e=>setGrade(e.target.value)}><option value="">{t("All grades")}</option><option>{t("A")}</option><option>{t("B")}</option><option>{t("C")}</option></select></label>
      <label>{t("Product")}<select value={productType} onChange={e=>setProductType(e.target.value)}><option value="">{t("All products")}</option><option value="BIO_COAL">{t("Bio-coal")}</option><option value="PYROLIGNEOUS_ACID">{t("Pyroligneous acid")}</option></select></label>
      <label>{t("Maximum price ₹/tonne")}<input type="number" min="0" step="100" value={maxPrice} onChange={e=>setMaxPrice(e.target.value)} placeholder={t("No limit")}/></label>
      <button type="button" className="filter-clear" onClick={clearFilters}>{t("Clear filters")}</button>
    </section>
    <div className="marketplace-meta"><strong>{lots.length} {" "}{t("published lots")}</strong><span>{grade?`${t("Grade")} ${grade}`:t("All grades")} {" "}{t("·")}{" "}{productType?t(productType):t("All products")}</span></div>
    {error&&<p className="error" role="alert">{t(error)}</p>}
    {loading?<p className="loading-card">{t("Loading published lots…")}</p>:!error&&<div className="lot-grid">{lots.map(l=><article className="lot-card" key={l.id}>
      <div className="lot-card-top"><span className={`grade-chip grade-${l.grade?.toLowerCase()}`}>{t("Grade")}{" "}{l.grade}</span><Provenance value={l.provenance}/></div>
      <p className="lot-code">{l.code}</p>
      <h2>{t(l.productType==="PYROLIGNEOUS_ACID"?"Pyroligneous acid":"Bio-coal")}</h2>
      <div className="lot-price"><span>{t("Offer price")}</span><strong>{t("₹")}{l.pricePerT.toLocaleString("en-IN")}<small>{t("/tonne")}</small></strong></div>
      <dl className="lot-specs"><div><dt>{t("Available")}</dt><dd>{l.quantityKg.toLocaleString("en-IN")} {" "}{t("kg")}</dd></div><div><dt>{t("HHV")}</dt><dd>{l.hhvKcalKg?`${l.hhvKcalKg} ${t("kcal/kg")}`:t("Not applicable")}</dd></div><div><dt>{t("Ash")}</dt><dd>{l.ashPct!==null&&l.ashPct!==undefined?`${l.ashPct}%`:t("Not reported")}</dd></div><div><dt>{t("Moisture")}</dt><dd>{l.moisturePct!==null&&l.moisturePct!==undefined?`${l.moisturePct}%`:t("Not reported")}</dd></div></dl>
      <Link className="lot-action" to={`/lot/${l.code}`}>{t("View traceability")}{" "}<span aria-hidden="true">{t("→")}</span></Link>
    </article>)}</div>}
    {!loading&&!error&&!lots.length&&<section className="empty-state"><h2>{t("No published lots match")}</h2><p>{t("Clear one or more filters or publish a lot from the hub portal.")}</p><button className="button" onClick={clearFilters}>{t("Clear filters")}</button></section>}
  </main></Layout>;
}

function Buyer() {
  const t = useTranslation();
  const { me } = useMe();
  const [lots,setLots]=useState<any[]>([]);const [orders,setOrders]=useState<any[]>([]);const [sales,setSales]=useState<any[]>([]);const [msg,setMsg]=useState("");
  const [request,setRequest]=useState({lotId:"",quantityKg:""});
  function load(){
    Promise.all([
      api("/marketplace/lots"),
      api("/buyer/orders"),
      api("/sales"),
    ]).then(([l,o,s])=>{setLots(l);setOrders(o);setSales(s.rows ?? [])}).catch(e=>setMsg(t(e.message)));
  }
  useEffect(load,[]);
  async function enquiry(code:string, quantityKg?:number){try{await api("/buyer/enquiries",{method:"POST",body:JSON.stringify({lotCode:code,message:"Buyer request for quotation",...(quantityKg===undefined?{}:{quantityKg})})});setMsg("RFQ sent");load();return true}catch(e:any){setMsg(t(e.message));return false}}
  const selectedLot = lots.find((lot:any)=>lot.id===request.lotId);
  const estimatedAmount = selectedLot ? Number(request.quantityKg||0)/1000*Number(selectedLot.pricePerT||0) : 0;
  async function createRequest(e:React.FormEvent){e.preventDefault();if(!selectedLot){setMsg(t("Select an available product"));return;}if(await enquiry(selectedLot.code,Number(request.quantityKg)))setMsg(`${t("Request submitted. Estimated purchase value: ₹")}${estimatedAmount.toLocaleString("en-IN")}`)}
  return <main className="page"><h1>{t("Industrial buyer portal")}</h1>{msg&&<p className="notice">{t(msg)}</p>}{me?.role === "INDUSTRIAL_BUYER" && <section className="panel buyer-request"><h2>{t("Request a product quantity")}</h2><form onSubmit={createRequest}><div className="grid-three"><label>{t("Product lot")}<select value={request.lotId} onChange={e=>setRequest({...request,lotId:e.target.value})} required><option value="">{t("Select product")}</option>{lots.map((lot:any)=><option key={lot.id} value={lot.id}>{lot.code} {" "}{t("—")}{" "}{t(lot.productType==="PYROLIGNEOUS_ACID"?"Pyroligneous acid":"Bio-coal")}</option>)}</select></label><label>{t("Quantity")}<select name="unit" disabled><option>{t("kg / litres")}</option></select></label><label>{t("Required quantity")}<input type="number" min="1" value={request.quantityKg} onChange={e=>setRequest({...request,quantityKg:e.target.value})} required/></label></div>{selectedLot&&<div className="request-estimate"><span>{t("Listed rate: ₹")}{selectedLot.pricePerT.toLocaleString("en-IN")} {" "}{t("per tonne")}</span><strong>{t("Indicative value: ₹")}{estimatedAmount.toLocaleString("en-IN")}</strong><small>{t("Final price and taxes are confirmed by the hub after review.")}</small></div>}<button className="button">{t("Submit purchase request")}</button></form></section>}<section className="grid-three cards">{lots.map(l=><article key={l.id}><h2>{l.code}</h2><p>{l.quantityKg} {" "}{t("kg · ₹")}{l.pricePerT}{t("/t")}</p>{me?.role === "INDUSTRIAL_BUYER" && <button className="button" onClick={()=>enquiry(l.code)}>{t("Send RFQ")}</button>}</article>)}</section><section className="panel"><h2>{t("Orders")}</h2>{orders.length?<table><thead><tr><th>{t("Lot")}</th><th>{t("Status")}</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td>{o.lot?.code}</td><td><span className={`status-badge status-${String(o.status).toLowerCase()}`}>{t(o.status)}</span></td></tr>)}</tbody></table>:<p>{t("No orders yet.")}</p>}</section><section className="panel"><h2>{t("Invoices and balance")}</h2>{sales.length?<table><thead><tr><th>{t("Invoice")}</th><th>{t("Status")}</th><th>{t("Balance due")}</th><th>{t("Document")}</th></tr></thead><tbody>{sales.map(sale=><tr key={sale.id}><td>{sale.saleNo}</td><td>{t(sale.paymentStatus)}</td><td>₹{(sale.balanceDuePaisa/100).toLocaleString("en-IN")}</td><td><a href={`${API}/sales/${sale.id}/invoice`} target="_blank" rel="noreferrer">{t("Open invoice")}</a></td></tr>)}</tbody></table>:<p>{t("No invoices yet.")}</p>}</section></main>;
}

function LotLookup() {
  const t = useTranslation();
  const {code}=useParams();const [lot,setLot]=useState<any>(null);const [error,setError]=useState("");
  useEffect(()=>{api(`/public/lots/${code}`).then(setLot).catch(e=>setError(e.message))},[code]);
  return <Layout><main className="page"><h1>{t("Public lot lookup")}</h1>{error&&<p className="error">{t(error)}</p>}{lot&&<div className="panel"><h2>{lot.code}</h2><p>{t("Hub:")}{" "}{t(lot.hub.name)}</p><p>{t("Batch:")}{" "}{lot.batch.code}</p><p>{t("Quantity:")}{" "}{lot.quantityKg} {" "}{t("kg")}</p><h3>{t("Farmer lots")}</h3>{lot.batch.inputs.map((x:any)=><p key={x.id}>{t(x.intake.listing.locationText)} {" "}{t("—")}{" "}{x.intake.weighedKg} {" "}{t("kg")}</p>)}<h3>{t("Batch quality")}</h3>{lot.batch.qualityTests.map((q:any)=><p key={q.id}>{t("HHV")}{" "}{q.hhvKcalKg} {" "}{t("kcal/kg · Grade")}{" "}{q.grade} <Provenance value={q.provenance}/></p>)}<h3>{t("Orders")}</h3>{lot.orders.length?lot.orders.map((o:any)=><p key={o.id}>{t(o.status)}</p>):<p>{t("No orders linked to this lot.")}</p>}</div>}</main></Layout>;
}

function Admin() {
  const t = useTranslation();

  const [analytics,setAnalytics]=useState<any>(null);const [users,setUsers]=useState<any[]>([]);const [audit,setAudit]=useState<any[]>([]);const [enquiries,setEnquiries]=useState<any[]>([]);const [residues,setResidues]=useState<any[]>([]);const [msg,setMsg]=useState("");
  function load(){Promise.all([api("/admin/analytics"),api("/admin/users"),api("/admin/audit"),api("/admin/enquiries"),api("/public/residue-types")]).then(([a,u,l,e,r])=>{setAnalytics(a);setUsers(u);setAudit(l);setEnquiries(e);setResidues(r)}).catch(e=>setMsg(t(e.message)))}
  useEffect(load,[]);
  async function verify(id:string,status:string){await api(`/admin/users/${id}/verify`,{method:"POST",body:JSON.stringify({verified:status})});load()}
  async function saveResidue(r:any){await api(`/admin/residue-types/${r.id}`,{method:"PUT",body:JSON.stringify(r)});setMsg("Reference data saved")}
  return <main className="page"><h1>{t("Administration")}</h1>{msg&&<p className="notice">{t(msg)}</p>}<div className="metrics">{analytics&&Object.entries(analytics).map(([k,v])=><p key={k}>{k}<strong>{String(v)}</strong></p>)}</div><section className="panel"><h2>{t("Users")}</h2><table><thead><tr><th>{t("Email")}</th><th>{t("Role")}</th><th>{t("Status")}</th><th>{t("Action")}</th></tr></thead><tbody>{users.map(u=><tr key={u.id}><td>{u.email}</td><td>{u.role}</td><td>{u.verified}</td><td>{u.verified!=="VERIFIED"&&<button onClick={()=>verify(u.id,"VERIFIED")}>{t("Verify")}</button>}</td></tr>)}</tbody></table></section><section className="panel"><h2>{t("Reference data")}</h2>{residues.map(r=><div className="reference-row" key={r.id}><strong>{r.name}</strong><Provenance value={r.provenance}/><label>{t("Bio-coal HHV")}<input type="number" defaultValue={r.bioCoalHhv??""} onBlur={e=>{r.bioCoalHhv=e.target.value?Number(e.target.value):null}}/></label><button onClick={()=>saveResidue(r)}>{t("Save")}</button></div>)}</section><section className="panel"><h2>{t("Enquiries")}</h2>{enquiries.length?enquiries.map(e=><p key={e.id}><strong>{e.name}</strong>{t(":")}{" "}{e.message}</p>):<p>{t("No enquiries.")}</p>}</section><section className="panel"><h2>{t("Audit log")}</h2>{audit.slice(0,20).map(a=><p key={a.id}>{a.action} {" "}{t("·")}{" "}{a.entity} {" "}{t("·")}{" "}{a.createdAt}</p>)}</section><a className="button" href={`${API}/admin/export?format=csv`} target="_blank">{t("Export CSV")}</a></main>;
}

function App() {
  const [language, setLanguage] = useState<Language>(() => window.localStorage.getItem("agroloop-language") === "hi" ? "hi" : "en");
  useEffect(() => {
    window.localStorage.setItem("agroloop-language", language);
    document.documentElement.lang = language;
  }, [language]);
  return <LanguageContext.Provider value={{ language, setLanguage }}><BrowserRouter><Routes>
    <Route path="/" element={<Home/>}/>
    <Route path="/login" element={<Login/>}/>
    <Route path="/register" element={<Register/>}/>
    <Route path="/not-authorised" element={<NotAuthorised/>}/>
    <Route path="/research" element={<RoleGuard roles={["FARMER","INDUSTRIAL_BUYER","HUB_OPERATOR","ADMIN"]}><Research/></RoleGuard>}/>
    <Route path="/data" element={<RoleGuard roles={["FARMER","INDUSTRIAL_BUYER","HUB_OPERATOR","ADMIN"]}><DataPage/></RoleGuard>}/>
    <Route path="/marketplace" element={<RoleGuard roles={["INDUSTRIAL_BUYER","HUB_OPERATOR","ADMIN"]}><Marketplace/></RoleGuard>}/>
    <Route path="/lot/:code" element={<LotLookup/>}/>
    <Route path="/farmer" element={<RoleGuard roles={["FARMER","HUB_OPERATOR","ADMIN"]}><Layout><Farmer/></Layout></RoleGuard>}/>
    <Route path="/purchases" element={<RoleGuard roles={["FARMER","HUB_OPERATOR","ADMIN"]}><FarmerPurchases/></RoleGuard>}/>
    <Route path="/hub" element={<RoleGuard roles={["HUB_OPERATOR","ADMIN"]}><Layout><Hub/></Layout></RoleGuard>}/>
    <Route path="/buyer" element={<RoleGuard roles={["INDUSTRIAL_BUYER","HUB_OPERATOR","ADMIN"]}><Layout><Buyer/></Layout></RoleGuard>}/>
    <Route path="/admin" element={<RoleGuard roles={["ADMIN"]}><Layout><Admin/></Layout></RoleGuard>}/>
    <Route path="/procurement" element={<RoleGuard roles={["HUB_OPERATOR","ADMIN"]}><Layout><Procurement/></Layout></RoleGuard>}/>
    <Route path="/sales" element={<RoleGuard roles={["HUB_OPERATOR","ADMIN"]}><Layout><SalesLedger/></Layout></RoleGuard>}/>
    <Route path="/inventory" element={<RoleGuard roles={["HUB_OPERATOR","ADMIN"]}><Layout><InventoryAndReports/></Layout></RoleGuard>}/>
    <Route path="/reports" element={<RoleGuard roles={["HUB_OPERATOR","ADMIN"]}><Layout><InventoryAndReports/></Layout></RoleGuard>}/>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes></BrowserRouter></LanguageContext.Provider>;
}

ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);
