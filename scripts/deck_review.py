"""Read the headline and deck as an isolated card. Flag copy for an editor, never invent a replacement."""
from pathlib import Path
import re, json, html

ROOT = Path(__file__).resolve().parents[1]
WHY = re.compile(r"\b(why|how)\b", re.I)
ANSWER = re.compile(
    r"\b(because|due to|explains why|the (?:answer|reason) is|that(?:’|')s why|"
    r"can (?:turn|make|trigger)|caus(?:es|ed)|(?:can )?trigger(?:s|ed)?|is caused by|"
    r"is named (?:for|after)|comes from|(?:is|was) (?:built|designed) to)\b", re.I)
VAGUE = re.compile(r"\b(?:may surprise you|you won.t believe|more than meets the eye|"
                   r"the (?:real|full) story|the answer (?:may|might)|not (?:the one|what) (?:most|you)|"
                   r"not the most important one|the public records point to a larger problem)\b",re.I)
SERVICE = {'traffic','weather','public safety','service alert','public notice','breaking','emergency'}

# Narrow prompts for the editor. Never rewrite a headline or adjust a story's rank here.
SCORE = re.compile(r"\b\d+(?:\.\d+)?[ -](?:points?|pts|assists?|rebounds?|saves?)\b", re.I)
STAKES = re.compile(
    r"\b(?:wins?|won|beats?|beat|lost|loss|defeat\w*|victory|behind|ahead|away|"
    r"advanc\w+|qualif\w+|clinche?\w*|eliminat\w+|medal\w*|gold|record\w*|"
    r"finals?|title|playoffs?|comeback|overtime|tie[ds]?|short|shy|miss\w*)\b", re.I)
OPAQUE_COUNT = re.compile(r"^what\s+[\d,]+\s+.{1,55}\b(?:revealed|tell us|told us|showed)\s+about\b", re.I)
PROCESS = re.compile(r"\b(?:phase\s+(?:\d+|[ivx]+)|application|proposal|by-?law|tribunal)\b.*\bwhat (?:happens|comes) next\?", re.I)

def angle_review(title, section):
    """Catch a few common cases where readers have to supply the stakes."""
    if section.lower() in SERVICE:
        return []
    if SCORE.search(title) and not STAKES.search(title) and (
            'sport' in section.lower() or re.search(r'\b(scored?|earned|seconds|goals?|athlete|swimmer|player)\b', title, re.I)):
        return ['Can a non-fan tell what the score means? Try the athlete, turning point or outcome first.']
    if OPAQUE_COUNT.search(title):
        return ['Name the discovery or a familiar subject. Can a reader judge the count without a baseline?']
    if PROCESS.search(title):
        return ['Replace the procedural question with the concrete decision a neighbour cares about.']
    return []

def words(text):
    return set(re.findall(r"[a-z0-9]+", text.casefold())) - {'the','at','in','a','is','it','an','of','to','on','for','and'}

def review(headline, deck, section=''):
    title, deck = headline.strip(), deck.strip()
    notes = angle_review(title, section)
    if not deck:
        return notes + ['Add a deck with a specific local detail.']
    if VAGUE.search(deck):
        notes.append('Replace generic suspense with a concrete observation.')
    if re.match(r'^(?:This|That|It|They|He|She)\b', deck, re.I) and not words(deck) & words(title):
        notes.append('Read this out of context. Is the subject clear?')
    if words(deck) and len(words(deck) & words(title))/len(words(deck)) >= .8:
        notes.append('The deck repeats the headline. Add a new detail.')
    if section.lower() not in SERVICE and WHY.search(title) and ANSWER.search(deck):
        notes.append('Possible giveaway. Set up the question and explain the cause in the opening paragraphs.')
    return notes

def audit(root=ROOT):
    entries=json.loads((root/'stories/search-index.json').read_text()) + json.loads((root/'news/editions.json').read_text())
    flagged={}
    def extract(doc,tag):
        match=re.search(tag,doc,re.I|re.S)
        return html.unescape(re.sub('<[^>]*>','',match[1])).strip() if match else ''
    for item in entries:
        doc=(root/item['url'].strip('/')/'index.html').read_text()
        title=extract(doc,r'<h1[^>]*>(.*?)</h1>')
        deck=extract(doc,r'<p[^>]*class="(?:year-deck|article-deck|deck|dek)"[^>]*>(.*?)</p>')
        if not deck:
            deck=extract(doc,r'<meta name="description" content="([^"]*)"')
        issues=review(title,deck,item.get('section',item.get('label','')))
        if issues:flagged[item['url']]=issues
    print(f'Deck review checked {len(entries)} articles. {len(flagged)} need a second look.')
    for path,issues in flagged.items():
        print(path,' '.join(issues))
    return flagged

if __name__=='__main__':
    audit()
