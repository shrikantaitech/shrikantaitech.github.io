# अदितीची आवाज ओळख सेवा

ही मांडणी [वेब डेमो](https://shrikantaitech.github.io/voice-agent-demo/) साठी आहे. GitHub Pages वर बदल प्रसिद्ध केल्यावर Cloudflare Worker आपोआप अपडेट होत नाही. नवीन keys मिळेपर्यंत चालू Worker तसाच ठेवता येईल.

## Sarvam वापरताना

पहिल्या प्रयत्नासाठी `SARVAM_API_KEY` वापरली जाते. `REALTIME_STT_MODEL` मध्ये `saaras:v4` आणि `SARVAM_MODEL` मध्ये `sarvam-105b-conversations` ठेवा. पेज आवाजासाठी `bulbul:v4-flash` मागते. या मॉडेल्ससाठी खात्यावर सेवा उपलब्ध असावी. WebSocket बंद पडला तर आधीच रेकॉर्ड झालेली क्लिप पाठवली जाते. खालील `STT_CONFIG` ही त्या क्लिपसाठीची सेटिंग आहे. इतर तीन keys ऐच्छिक आहेत.

## Android वरून सेटअप

1. Chrome मध्ये [Cloudflare Dashboard](https://dash.cloudflare.com/) उघडा. गरज पडल्यास Chrome च्या मेनूमधून **Desktop site** वापरा. **Workers & Pages → aditi-llm** उघडा. आधीची आवृत्ती आणि deployment नोंदवून ठेवा.
2. **Settings → Bindings** मध्ये **METER** हा Durable Object आणि **Settings → Variables and Secrets** मध्ये सध्याचे **CLIENTS**, **GLOBAL_DAILY_PAISE**, **KILL** व **SARVAM_API_KEY** तपासा. चालू सेटिंग्ज जपा. METER नसेल तर आधी ते जोडा. नवीन मार्गावर खर्चाचा हिशेब उपलब्ध नसेल तर विनंती थांबते.
3. **Variables and Secrets → Add → Secret** मधून उपलब्ध असलेल्या API keys खाली दिलेल्या नावांनी जोडा. त्या GitHub, चॅट, पेजचा कोड किंवा साध्या Text सेटिंगमध्ये टाकू नका. नवीन key जोडण्यापूर्वी त्या खात्याची किंमत आणि मर्यादा तपासा. चॅटचे सदस्यत्व आणि API वापराचा खर्च वेगळा असू शकतो.
4. **Add → Text** मधून `STT_CONFIG` नावाची सेटिंग जोडा. [wrangler.toml](./wrangler.toml) मधील `STT_CONFIG` खालील पहिल्या `{` पासून शेवटच्या `}` पर्यंत पूर्ण JSON कॉपी करा. तीन अवतरणचिन्हे कॉपी करू नका. उपलब्ध मॉडेल्स व बजेटनुसार बदल करा आणि सेव्ह करा. एखाद्या खात्याची key आधीच दुसऱ्या कामासाठी जोडली असेल तर त्या सेवेचा वापर टाळण्यासाठी तिची नोंद `providers` यादीतून काढा.
5. **Edit code** मध्ये सध्याच्या Worker चा बॅकअप ठेवा आणि [worker.js](./worker.js) मधील पूर्ण कोड वापरा. सध्याच्या Worker मध्ये स्वतंत्र बदल असतील तर ते जपून अपडेट करा. **Deploy** करा. एकाच वेळी CLI आणि Dashboard दोन्ही ठिकाणांहून सेटिंग्ज बदलू नका. पुढील Wrangler deployment मध्ये फाइलमधल्या सेटिंग्ज लागू होऊ शकतात.

| सेवा | Secret चे नाव | अधिकृत माहिती |
|---|---|---|
| Sarvam | `SARVAM_API_KEY` | [Speech to text](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe) |
| Google Gemini | `GEMINI_API_KEY` | [Audio input](https://ai.google.dev/gemini-api/docs/audio) |
| OpenAI | `OPENAI_API_KEY` | [Transcriptions](https://developers.openai.com/api/docs/guides/speech-to-text) |
| Grok | `XAI_API_KEY` | [Speech to text](https://docs.x.ai/developers/model-capabilities/audio/speech-to-text) |

## कोणत्या वेळी पुढची सेवा वापरली जाते

- `providers` मधील क्रम, `model`, `timeoutMs`, `languages`, `prompt`, `minConfidence` व `deadlineMs` कोड न बदलता ठरवता येतात. Key नसलेल्या सेवा वगळल्या जातात. OpenAI मॉडेलला token log probabilities चा आधार नसेल तर `logprobs` हे `false` करा.
- पहिल्या सेवेला वेळ लागला, त्रुटी आली, मजकूर रिकामा आला, भाषा समर्थित नसली किंवा उपलब्ध confidence कमी असला तर त्याच क्लिपवर पुढची सेवा प्रयत्न करते. प्रत्येक प्रयत्नाआधी अंदाजित खर्चाचे आरक्षण होते. `paisePerSecond` हा अंदाज आहे. प्रत्यक्ष बिलासाठी संबंधित खात्याचा वापर तपासा.
- पहिला मजकूर चालू प्रश्नासाठी वापरता आला नाही तर डेमो एकदाच उरलेल्या सेवांमधून पुन्हा प्रयत्न करू शकतो. नकार किंवा संदिग्ध पुष्टीला होकारात बदलण्यासाठी पुन्हा प्रयत्न होत नाही. चुकून आलेला पण योग्य वाटणारा नंबर नेहमी ओळखता येत नाही.
- प्रत्येक विनंतीसाठी `deadlineMs` ही वेळ पेजच्या `data-recognition-timeout` पेक्षा कमी ठेवा. सगळ्या सेवा बंद पडल्यास उपलब्धतेनुसार ब्राउझरची आवाज ओळख वापरली जाऊ शकते. आवाजात उत्तर देण्यासाठी सध्याची Sarvam सेटिंग कायम आहे.
- `STT_CONFIG` काढल्यास या मार्गावर पूर्वीची Sarvam सेवा वापरली जाईल. फक्त नवीन सेवा बंद करण्यासाठी यादीत Sarvam एकटी ठेवा. खर्च तातडीने थांबवण्यासाठी `KILL` चे मूल्य `1` करा. यामुळे Worker मधील इतर AI सेवाही थांबतील.

## तपासणी

मोबाइलवर डेमो उघडून काल्पनिक माहिती वापरा. “मला tomorrow evening पाच वाजता checkup हवा आहे” असे बोलून वेळ तपासा. उत्पादन खात्यावर प्रत्यक्ष आवाज पाठवल्यास शुल्क लागू शकते. खऱ्या रुग्णाची माहिती वापरू नका.

विकासासाठी या फोल्डरमध्ये Node.js 24 वर `node recognition.test.mjs` आणि `node test.mjs` चालवा. या चाचण्यांमध्ये बाहेरच्या API वर क्लिप पाठवली जात नाही.
