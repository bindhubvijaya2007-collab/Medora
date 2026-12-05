"""Five-language message layer.

Supported languages are exactly: Kannada (kn), English (en), Hindi (hi),
Telugu (te) and Tamil (ta). English is the source language.

Policy enforced here:

* Non-clinical interface/API messages may be localised. Until a qualified
  reviewer signs a locale off, translations are returned with
  ``translationStatus = "unverified"``.
* Clinical text (warnings, interaction alerts, disclaimers, screening
  guidance) is **never** machine-localised. For any language other than
  English the original English wording is returned together with a localised
  ``translation_unavailable`` notice. This prevents an unreviewed translation
  from changing the meaning of a safety warning.
"""

from __future__ import annotations

from typing import Any, Final, Literal

SupportedLanguage = Literal["kn", "en", "hi", "te", "ta"]

SUPPORTED_LANGUAGES: Final[tuple[str, ...]] = ("kn", "en", "hi", "te", "ta")
DEFAULT_LANGUAGE: Final[str] = "en"

LANGUAGE_META: Final[dict[str, dict[str, Any]]] = {
    "kn": {"english": "Kannada", "native": "ಕನ್ನಡ", "locale": "kn-IN", "script": "kannada"},
    "en": {"english": "English", "native": "English", "locale": "en-IN", "script": "latin"},
    "hi": {"english": "Hindi", "native": "हिन्दी", "locale": "hi-IN", "script": "devanagari"},
    "te": {"english": "Telugu", "native": "తెలుగు", "locale": "te-IN", "script": "telugu"},
    "ta": {"english": "Tamil", "native": "தமிழ்", "locale": "ta-IN", "script": "tamil"},
}

#: Locales whose *clinical* content has been reviewed by a qualified reviewer.
#: Only English is signed off in this prototype.
MEDICALLY_VERIFIED_LANGUAGES: Final[frozenset[str]] = frozenset({"en"})


def _entry(clinical: bool, **translations: str) -> dict[str, Any]:
    return {"clinical": clinical, "translations": translations}


RESOURCES: Final[dict[str, dict[str, Any]]] = {
    # ---------------------------------------------------------- transport
    "errors.unauthorized": _entry(
        False,
        en="You need to sign in to continue.",
        kn="ಮುಂದುವರಿಯಲು ಸೈನ್ ಇನ್ ಮಾಡಿ.",
        hi="जारी रखने के लिए साइन इन करें।",
        te="కొనసాగడానికి సైన్ ఇన్ చేయండి.",
        ta="தொடர உள்நுழையவும்.",
    ),
    "errors.forbidden": _entry(
        False,
        en="You do not have access to this record.",
        kn="ಈ ದಾಖಲೆಗೆ ನಿಮಗೆ ಪ್ರವೇಶ ಇಲ್ಲ.",
        hi="इस रिकॉर्ड तक आपकी पहुँच नहीं है।",
        te="ఈ రికార్డుకు మీకు ప్రవేశం లేదు.",
        ta="இந்தப் பதிவுக்கு உங்களுக்கு அணுகல் இல்லை.",
    ),
    "errors.not_found": _entry(
        False,
        en="The requested information was not found.",
        kn="ಕೋರಿದ ಮಾಹಿತಿ ಸಿಗಲಿಲ್ಲ.",
        hi="अनुरोधित जानकारी नहीं मिली।",
        te="అభ్యర్థించిన సమాచారం లభించలేదు.",
        ta="கோரிய தகவல் கிடைக்கவில்லை.",
    ),
    "errors.validation": _entry(
        False,
        en="Some of the information provided is not valid.",
        kn="ನೀಡಿದ ಕೆಲವು ಮಾಹಿತಿ ಸರಿಯಾಗಿಲ್ಲ.",
        hi="दी गई कुछ जानकारी मान्य नहीं है।",
        te="ఇచ్చిన కొన్ని సమాచారం సరైనది కాదు.",
        ta="வழங்கிய சில தகவல்கள் செல்லுபடியாகாது.",
    ),
    "errors.rate_limited": _entry(
        False,
        en="Too many attempts. Please try again later.",
        kn="ಹೆಚ್ಚು ಪ್ರಯತ್ನಗಳು. ದಯವಿಟ್ಟು ನಂತರ ಪ್ರಯತ್ನಿಸಿ.",
        hi="बहुत अधिक प्रयास। कृपया बाद में पुनः प्रयास करें।",
        te="చాలా ప్రయత్నాలు. దయచేసి తర్వాత ప్రయత్నించండి.",
        ta="அதிக முயற்சிகள். பின்னர் மீண்டும் முயற்சிக்கவும்.",
    ),
    "errors.internal": _entry(
        False,
        en="The service could not complete the request. Please try again.",
        kn="ಸೇವೆ ವಿನಂತಿಯನ್ನು ಪೂರ್ಣಗೊಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ನಂತರ ಪ್ರಯತ್ನಿಸಿ.",
        hi="सेवा अनुरोध पूरा नहीं कर सकी। कृपया बाद में पुनः प्रयास करें।",
        te="సేవ అభ్యర్థనను పూర్తి చేయలేకపోయింది. దయచేసి తర్వాత ప్రయత్నించండి.",
        ta="சேவை கோரிக்கையை முடிக்க முடியவில்லை. பின்னர் முயற்சிக்கவும்.",
    ),
    "errors.payload_too_large": _entry(
        False,
        en="The request is too large.",
        kn="ವಿನಂತಿ ತುಂಬಾ ದೊಡ್ಡದಾಗಿದೆ.",
        hi="अनुरोध बहुत बड़ा है।",
        te="అభ్యర్థన చాలా పెద్దది.",
        ta="கோரிக்கை மிகப் பெரியது.",
    ),
    # --------------------------------------------------------------- auth
    "auth.invalid_credentials": _entry(
        False,
        en="The email or password is incorrect.",
        kn="ಇಮೇಲ್ ಅಥವಾ ಪಾಸ್‌ವರ್ಡ್ ತಪ್ಪಾಗಿದೆ.",
        hi="ईमेल या पासवर्ड गलत है।",
        te="ఇమెయిల్ లేదా పాస్‌వర్డ్ తప్పు.",
        ta="மின்னஞ்சல் அல்லது கடவுச்சொல் தவறானது.",
    ),
    "auth.account_exists": _entry(
        False,
        en="An account with this email already exists.",
        kn="ಈ ಇಮೇಲ್‌ನೊಂದಿಗೆ ಖಾತೆ ಈಗಾಗಲೇ ಇದೆ.",
        hi="इस ईमेल से खाता पहले से मौजूद है।",
        te="ఈ ఇమెయిల్‌తో ఖాతా ఇప్పటికే ఉంది.",
        ta="இந்த மின்னஞ்சலுடன் கணக்கு ஏற்கனவே உள்ளது.",
    ),
    "auth.email_unverified": _entry(
        False,
        en="Verify your email address before signing in.",
        kn="ಸೈನ್ ಇನ್ ಮಾಡುವ ಮೊದಲು ನಿಮ್ಮ ಇಮೇಲ್ ಪರಿಶೀಲಿಸಿ.",
        hi="साइन इन करने से पहले अपना ईमेल सत्यापित करें।",
        te="సైన్ ఇన్ చేయడానికి ముందు మీ ఇమెయిల్ ధృవీకరించండి.",
        ta="உள்நுழைவதற்கு முன் உங்கள் மின்னஞ்சலைச் சரிபார்க்கவும்.",
    ),
    "auth.professional_pending": _entry(
        False,
        en="Professional accounts need administrator verification before clinical access.",
        kn="ವೈದ್ಯಕೀಯ ಪ್ರವೇಶಕ್ಕೆ ಮೊದಲು ವೃತ್ತಿಪರ ಖಾತೆಗಳಿಗೆ ನಿರ್ವಾಹಕರ ಪರಿಶೀಲನೆ ಬೇಕು.",
        hi="नैदानिक पहुँच से पहले पेशेवर खातों को व्यवस्थापक सत्यापन चाहिए।",
        te="క్లినికల్ యాక్సెస్‌కు ముందు ప్రొఫెషనల్ ఖాతాలకు అడ్మిన్ ధృవీకరణ అవసరం.",
        ta="மருத்துவ அணுகலுக்கு முன் தொழில்முறை கணக்குகளுக்கு நிர்வாகி சரிபார்ப்பு தேவை.",
    ),
    "auth.password_reset_sent": _entry(
        False,
        en="If an account exists for that address, password reset instructions have been sent.",
        kn="ಆ ವಿಳಾಸಕ್ಕೆ ಖಾತೆ ಇದ್ದರೆ, ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಕೆ ಸೂಚನೆಗಳನ್ನು ಕಳುಹಿಸಲಾಗಿದೆ.",
        hi="यदि उस पते के लिए खाता है, तो पासवर्ड रीसेट निर्देश भेजे गए हैं।",
        te="ఆ చిరునామాకు ఖాతా ఉంటే, పాస్‌వర్డ్ రీసెట్ సూచనలు పంపబడ్డాయి.",
        ta="அந்த முகவரிக்கு கணக்கு இருந்தால், கடவுச்சொல் மீட்டமைப்பு வழிமுறைகள் அனுப்பப்பட்டுள்ளன.",
    ),
    "auth.password_changed": _entry(
        False,
        en="Your password has been updated.",
        kn="ನಿಮ್ಮ ಪಾಸ್‌ವರ್ಡ್ ನವೀಕರಿಸಲಾಗಿದೆ.",
        hi="आपका पासवर्ड अपडेट हो गया है।",
        te="మీ పాస్‌వర్డ్ నవీకరించబడింది.",
        ta="உங்கள் கடவுச்சொல் புதுப்பிக்கப்பட்டது.",
    ),
    "auth.email_verified": _entry(
        False,
        en="Email verified.",
        kn="ಇಮೇಲ್ ಪರಿಶೀಲಿಸಲಾಗಿದೆ.",
        hi="ईमेल सत्यापित हुआ।",
        te="ఇమెయిల్ ధృవీకరించబడింది.",
        ta="மின்னஞ்சல் சரிபார்க்கப்பட்டது.",
    ),
    "auth.logged_out": _entry(
        False,
        en="You have been signed out.",
        kn="ನೀವು ಸೈನ್ ಔಟ್ ಆಗಿದ್ದೀರಿ.",
        hi="आप साइन आउट हो गए हैं।",
        te="మీరు సైన్ అవుట్ అయ్యారు.",
        ta="நீங்கள் வெளியேறிவிட்டீர்கள்.",
    ),
    "auth.consent_required": _entry(
        False,
        en="Privacy, terms and health-data consent must be accepted to create an account.",
        kn="ಖಾತೆ ತೆರೆಯಲು ಗೋಪ್ಯತೆ, ನಿಯಮಗಳು ಮತ್ತು ಆರೋಗ್ಯ ದತ್ತಾಂಶ ಸಮ್ಮತಿ ಅಗತ್ಯ.",
        hi="खाता बनाने के लिए गोपनीयता, शर्तें और स्वास्थ्य-डेटा सहमति स्वीकार करना आवश्यक है।",
        te="ఖాతా సృష్టించడానికి గోప్యత, నిబంధనలు మరియు ఆరోగ్య డేటా సమ్మతి అంగీకరించాలి.",
        ta="கணக்கை உருவாக்க தனியுரிமை, விதிமுறைகள் மற்றும் சுகாதார தரவு ஒப்புதல் தேவை.",
    ),
    "auth.token_invalid": _entry(
        False,
        en="This link is invalid or has expired.",
        kn="ಈ ಲಿಂಕ್ ಅಮಾನ್ಯವಾಗಿದೆ ಅಥವಾ ಅವಧಿ ಮುಗಿದಿದೆ.",
        hi="यह लिंक अमान्य है या समाप्त हो गया है।",
        te="ఈ లింక్ చెల్లదు లేదా గడువు ముగిసింది.",
        ta="இந்த இணைப்பு செல்லாதது அல்லது காலாவதியானது.",
    ),
    "auth.role_not_self_assignable": _entry(
        False,
        en="Administrator and verified-professional status cannot be self-assigned.",
        kn="ನಿರ್ವಾಹಕ ಮತ್ತು ಪರಿಶೀಲಿತ ವೃತ್ತಿಪರ ಸ್ಥಾನಮಾನವನ್ನು ಸ್ವಯಂ ನಿಗದಿಪಡಿಸಲಾಗುವುದಿಲ್ಲ.",
        hi="व्यवस्थापक और सत्यापित-पेशेवर दर्जा स्वयं निर्धारित नहीं किया जा सकता।",
        te="అడ్మిన్ మరియు ధృవీకరించిన ప్రొఫెషనల్ హోదాను స్వయంగా కేటాయించలేరు.",
        ta="நிர்வாகி மற்றும் சரிபார்க்கப்பட்ட தொழில்முறை அந்தஸ்தை சுயமாக வழங்க முடியாது.",
    ),
    "auth.session_revoked": _entry(
        False,
        en="That session has been signed out.",
        kn="ಆ ಸೆಷನ್ ಸೈನ್ ಔಟ್ ಆಗಿದೆ.",
        hi="वह सत्र साइन आउट हो गया है।",
        te="ఆ సెషన్ సైన్ అవుట్ అయింది.",
        ta="அந்த அமர்வு வெளியேறியது.",
    ),
    # ------------------------------------------------------------ profile
    "profile.updated": _entry(
        False,
        en="Profile updated.",
        kn="ಪ್ರೊಫೈಲ್ ನವೀಕರಿಸಲಾಗಿದೆ.",
        hi="प्रोफ़ाइल अपडेट हुई।",
        te="ప్రొఫైల్ నవీకరించబడింది.",
        ta="சுயவிவரம் புதுப்பிக்கப்பட்டது.",
    ),
    "profile.deletion_submitted": _entry(
        False,
        en="Your account deletion request has been submitted for review.",
        kn="ನಿಮ್ಮ ಖಾತೆ ಅಳಿಸುವಿಕೆ ವಿನಂತಿ ಪರಿಶೀಲನೆಗೆ ಸಲ್ಲಿಸಲಾಗಿದೆ.",
        hi="आपका खाता हटाने का अनुरोध समीक्षा के लिए भेज दिया गया है।",
        te="మీ ఖాతా తొలగింపు అభ్యర్థన సమీక్ష కోసం సమర్పించబడింది.",
        ta="உங்கள் கணக்கு நீக்கக் கோரிக்கை மதிப்பாய்வுக்கு சமர்ப்பிக்கப்பட்டது.",
    ),
    "consent.health_withdrawn": _entry(
        False,
        en="Health-data processing consent has been withdrawn. Clinical features are unavailable until consent is restored.",
        kn="ಆರೋಗ್ಯ ದತ್ತಾಂಶ ಸಮ್ಮತಿಯನ್ನು ಹಿಂಪಡೆಯಲಾಗಿದೆ. ಸಮ್ಮತಿ ಮರುಸ್ಥಾಪಿಸುವವರೆಗೆ ವೈದ್ಯಕೀಯ ವೈಶಿಷ್ಟ್ಯಗಳು ಲಭ್ಯವಿಲ್ಲ.",
        hi="स्वास्थ्य-डेटा सहमति वापस ले ली गई है। सहमति बहाल होने तक नैदानिक सुविधाएँ उपलब्ध नहीं हैं।",
        te="ఆరోగ్య డేటా సమ్మతి ఉపసంహరించబడింది. సమ్మతి పునరుద్ధరించే వరకు క్లినికల్ ఫీచర్లు అందుబాటులో ఉండవు.",
        ta="சுகாதார தரவு ஒப்புதல் வாபஸ் பெறப்பட்டது. ஒப்புதல் மீட்டெடுக்கும் வரை மருத்துவ அம்சங்கள் கிடைக்காது.",
    ),
    "consent.updated": _entry(
        False,
        en="Consent preference updated.",
        kn="ಸಮ್ಮತಿ ಆಯ್ಕೆ ನವೀಕರಿಸಲಾಗಿದೆ.",
        hi="सहमति वरीयता अपडेट हुई।",
        te="సమ్మతి ప్రాధాన్యత నవీకరించబడింది.",
        ta="ஒப்புதல் விருப்பம் புதுப்பிக்கப்பட்டது.",
    ),
    # ------------------------------------------------------------ reports
    "report.shared": _entry(
        False,
        en="Report shared with the selected verified professional.",
        kn="ಪರಿಶೀಲಿತ ವೃತ್ತಿಪರರೊಂದಿಗೆ ವರದಿ ಹಂಚಿಕೊಳ್ಳಲಾಗಿದೆ.",
        hi="सत्यापित पेशेवर के साथ रिपोर्ट साझा की गई।",
        te="ధృవీకరించిన ప్రొఫెషనల్‌తో నివేదిక పంచబడింది.",
        ta="சரிபார்க்கப்பட்ட நிபுணருடன் அறிக்கை பகிரப்பட்டது.",
    ),
    "report.consent_required": _entry(
        False,
        en="Explicit consent is required before sharing a report.",
        kn="ವರದಿ ಹಂಚಿಕೊಳ್ಳುವ ಮೊದಲು ಸ್ಪಷ್ಟ ಸಮ್ಮತಿ ಅಗತ್ಯ.",
        hi="रिपोर्ट साझा करने से पहले स्पष्ट सहमति आवश्यक है।",
        te="నివేదిక పంచుకునే ముందు స్పష్టమైన సమ్మతి అవసరం.",
        ta="அறிக்கையைப் பகிர்வதற்கு முன் வெளிப்படையான ஒப்புதல் தேவை.",
    ),
    # -------------------------------------------------------------- sync
    "sync.completed": _entry(
        False,
        en="Synchronisation completed.",
        kn="ಸಿಂಕ್ರೊನೈಸೇಶನ್ ಪೂರ್ಣಗೊಂಡಿದೆ.",
        hi="सिंक्रोनाइज़ेशन पूरा हुआ।",
        te="సింక్రొనైజేషన్ పూర్తయింది.",
        ta="ஒத்திசைவு முடிந்தது.",
    ),
    "sync.conflict": _entry(
        False,
        en="Some records changed on another device and need your review.",
        kn="ಕೆಲವು ದಾಖಲೆಗಳು ಇನ್ನೊಂದು ಸಾಧನದಲ್ಲಿ ಬದಲಾಗಿವೆ; ಪರಿಶೀಲಿಸಿ.",
        hi="कुछ रिकॉर्ड दूसरे डिवाइस पर बदले हैं; कृपया जाँचें।",
        te="కొన్ని రికార్డులు మరో పరికరంలో మారాయి; సమీక్షించండి.",
        ta="சில பதிவுகள் வேறு சாதனத்தில் மாறியுள்ளன; சரிபார்க்கவும்.",
    ),
    "offline.internet_required": _entry(
        False,
        en="This action needs an internet connection.",
        kn="ಈ ಕ್ರಿಯೆಗೆ ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕ ಬೇಕು.",
        hi="इस क्रिया के लिए इंटरनेट कनेक्शन आवश्यक है।",
        te="ఈ చర్యకు ఇంటర్నెట్ కనెక్షన్ అవసరం.",
        ta="இந்தச் செயலுக்கு இணைய இணைப்பு தேவை.",
    ),
    # ---------------------------------------------------------- pharmacy
    "pharmacy.unknown_availability": _entry(
        False,
        en="Availability is unknown for this pharmacy.",
        kn="ಈ ಔಷಧಿ ಅಂಗಡಿಯಲ್ಲಿ ಲಭ್ಯತೆ ತಿಳಿದಿಲ್ಲ.",
        hi="इस फार्मेसी में उपलब्धता अज्ञात है।",
        te="ఈ ఫార్మసీలో లభ్యత తెలియదు.",
        ta="இந்த மருந்தகத்தில் இருப்பு தெரியவில்லை.",
    ),
    "pharmacy.no_integration": _entry(
        False,
        en="This pharmacy does not share inventory data.",
        kn="ಈ ಔಷಧಿ ಅಂಗಡಿ ದಾಸ್ತಾನು ಮಾಹಿತಿ ಹಂಚಿಕೊಳ್ಳುವುದಿಲ್ಲ.",
        hi="यह फार्मेसी इन्वेंटरी डेटा साझा नहीं करती।",
        te="ఈ ఫార్మసీ ఇన్వెంటరీ డేటా పంచుకోదు.",
        ta="இந்த மருந்தகம் இருப்புத் தரவைப் பகிரவில்லை.",
    ),
    # ------------------------------------------------------ notifications
    "notifications.preferences_updated": _entry(
        False,
        en="Notification preferences updated.",
        kn="ಅಧಿಸೂಚನೆ ಆಯ್ಕೆಗಳು ನವೀಕರಿಸಲಾಗಿದೆ.",
        hi="सूचना वरीयताएँ अपडेट हुईं।",
        te="నోటిఫికేషన్ ప్రాధాన్యతలు నవీకరించబడ్డాయి.",
        ta="அறிவிப்பு விருப்பங்கள் புதுப்பிக்கப்பட்டன.",
    ),
    "review.submitted": _entry(
        False,
        en="Review request submitted.",
        kn="ಪರಿಶೀಲನೆ ವಿನಂತಿ ಸಲ್ಲಿಸಲಾಗಿದೆ.",
        hi="समीक्षा अनुरोध सबमिट हुआ।",
        te="సమీక్ష అభ్యర్థన సమర్పించబడింది.",
        ta="மதிப்பாய்வு கோரிக்கை சமர்ப்பிக்கப்பட்டது.",
    ),
    "review.decision_recorded": _entry(
        False,
        en="Professional decision recorded.",
        kn="ವೃತ್ತಿಪರ ನಿರ್ಧಾರ ದಾಖಲಾಗಿದೆ.",
        hi="पेशेवर निर्णय दर्ज हुआ।",
        te="ప్రొఫెషనల్ నిర్ణయం నమోదైంది.",
        ta="தொழில்முறை முடிவு பதிவு செய்யப்பட்டது.",
    ),
    "admin.action_recorded": _entry(
        False,
        en="Administrative action recorded.",
        kn="ಆಡಳಿತ ಕ್ರಿಯೆ ದಾಖಲಾಗಿದೆ.",
        hi="प्रशासनिक कार्रवाई दर्ज हुई।",
        te="పరిపాలన చర్య నమోదైంది.",
        ta="நிர்வாக நடவடிக்கை பதிவு செய்யப்பட்டது.",
    ),
    # ------------------------------------------------------ clinical text
    # Every entry below is clinical: only reviewed English is ever returned.
    "clinical.translation_unavailable": _entry(
        False,
        en="A verified translation of this medical text is not available. The original English wording is shown.",
        kn="ಈ ವೈದ್ಯಕೀಯ ಪಠ್ಯದ ಪರಿಶೀಲಿತ ಅನುವಾದ ಲಭ್ಯವಿಲ್ಲ. ಮೂಲ ಇಂಗ್ಲಿಷ್ ಪಠ್ಯವನ್ನು ತೋರಿಸಲಾಗಿದೆ.",
        hi="इस चिकित्सकीय पाठ का सत्यापित अनुवाद उपलब्ध नहीं है। मूल अंग्रेज़ी पाठ दिखाया गया है।",
        te="ఈ వైద్య పాఠ్యానికి ధృవీకరించిన అనువాదం అందుబాటులో లేదు. అసలు ఆంగ్ల పాఠ్యం చూపబడింది.",
        ta="இந்த மருத்துவ உரைக்கு சரிபார்க்கப்பட்ட மொழிபெயர்ப்பு இல்லை. அசல் ஆங்கில உரை காட்டப்படுகிறது.",
    ),
    "interaction.serious_alert": _entry(
        True,
        en=(
            "Potential serious interaction identified between medicines in your medication list. "
            "Contact your doctor or pharmacist promptly for instructions. Do not stop, combine, "
            "change doses or reschedule prescribed medicines based only on this automated result."
        ),
    ),
    "interaction.no_evidence": _entry(
        True,
        en=(
            "No known interaction was identified in the available evidence. This does not mean the "
            "combination has been proven safe, and it does not replace advice from a doctor or pharmacist."
        ),
    ),
    "medicine.no_guarantee": _entry(
        True,
        en=(
            "No recorded allergy match was found. This does not guarantee that the medicine is safe "
            "for you. Speak to a doctor or pharmacist before taking it."
        ),
    ),
    "screening.emergency": _entry(
        True,
        en=(
            "Some of the symptoms you described may need emergency care. Contact local emergency "
            "services now. Do not wait for an online review."
        ),
    ),
    "screening.disclaimer": _entry(
        True,
        en=(
            "This screening is not a diagnosis. It cannot confirm or rule out any condition and must "
            "not replace assessment by a qualified healthcare professional. It does not recommend "
            "prescription treatment."
        ),
    ),
    "report.prototype_label": _entry(
        True,
        en=(
            "MEDORA is a prototype. This report has not been clinically validated and must not be used "
            "as the only basis for a medical decision."
        ),
    ),
}


def resolve_language(value: str | None, fallback: str = DEFAULT_LANGUAGE) -> str:
    """Map an ``Accept-Language`` header or user preference to a supported code."""
    if not value:
        return fallback if fallback in SUPPORTED_LANGUAGES else DEFAULT_LANGUAGE
    # Accept-Language may be "kn-IN,kn;q=0.9,en;q=0.8" — take the highest preference.
    for chunk in str(value).split(","):
        candidate = chunk.split(";")[0].strip().replace("_", "-").lower()
        base = candidate.split("-")[0]
        if base in SUPPORTED_LANGUAGES:
            return base
    return fallback if fallback in SUPPORTED_LANGUAGES else DEFAULT_LANGUAGE


def _format(text: str, variables: dict[str, Any] | None) -> str:
    if not variables:
        return text
    try:
        return text.format(**variables)
    except (KeyError, IndexError, ValueError):
        return text


def localize(key: str, language: str = DEFAULT_LANGUAGE, variables: dict[str, Any] | None = None) -> dict[str, Any]:
    """Return a fully described localised message.

    The shape is stable so clients and audit records can reason about whether a
    translation was verified, unavailable, or deliberately replaced by the
    authoritative English clinical wording.
    """
    lang = resolve_language(language)
    entry = RESOURCES.get(key)
    if entry is None:
        # Never leak an internal key as visible copy.
        entry = RESOURCES["errors.internal"]
        key = "errors.internal"

    clinical: bool = bool(entry["clinical"])
    english = _format(entry["translations"]["en"], variables)

    if clinical:
        notice = _format(RESOURCES["clinical.translation_unavailable"]["translations"][lang], None)
        return {
            "key": key,
            "text": english,
            "english": english,
            "language": lang,
            "sourceLanguage": "en",
            "clinical": True,
            "verified": True,
            "translationStatus": "not_localised",
            "notice": notice if lang != "en" else None,
        }

    if lang == DEFAULT_LANGUAGE:
        return {
            "key": key,
            "text": english,
            "english": english,
            "language": "en",
            "sourceLanguage": "en",
            "clinical": False,
            "verified": True,
            "translationStatus": "verified",
            "notice": None,
        }

    translated = entry["translations"].get(lang)
    if not translated:
        return {
            "key": key,
            "text": english,
            "english": english,
            "language": lang,
            "sourceLanguage": "en",
            "clinical": False,
            "verified": False,
            "translationStatus": "unavailable",
            "notice": None,
        }

    return {
        "key": key,
        "text": _format(translated, variables),
        "english": english,
        "language": lang,
        "sourceLanguage": lang,
        "clinical": False,
        "verified": lang in MEDICALLY_VERIFIED_LANGUAGES,
        "translationStatus": "verified" if lang in MEDICALLY_VERIFIED_LANGUAGES else "unverified",
        "notice": None,
    }


def clinical_text(key: str, language: str = DEFAULT_LANGUAGE) -> dict[str, Any]:
    """Return authoritative English clinical text plus a translation notice."""
    return localize(key, language)


def language_catalogue() -> list[dict[str, Any]]:
    """Metadata about each supported language, including verification status."""
    return [
        {
            "code": code,
            **LANGUAGE_META[code],
            "medicallyVerified": code in MEDICALLY_VERIFIED_LANGUAGES,
            "clinicalTranslationsAvailable": code in MEDICALLY_VERIFIED_LANGUAGES,
        }
        for code in SUPPORTED_LANGUAGES
    ]
