import type { SongBankEntry } from '@/types';

const SEED_TIMESTAMP = 1765270000000;

/**
 * Curated starter Song Bank pre-loaded on first launch so media volunteers
 * can search, preview, and assemble a youth worship setlist offline in seconds.
 */
export function createStarterSongBankEntries(): SongBankEntry[] {
  return [
    {
      id: 'starter-lord-i-lift-your-name',
      title: 'Lord, I Lift Your Name on High',
      artist: 'Rick Founds / Youth Worship',
      category: 'Praise',
      language: 'English',
      keySignature: 'G',
      tags: ['medley', 'youth', 'opener', 'cross'],
      favorite: true,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
      rawLyrics: `[Verse 1]
Lord, I lift Your name on high
Lord, I love to sing Your praises
I'm so glad You're in my life
I'm so glad You came to save us

[Chorus]
You came from heaven to earth
To show the way
From the earth to the cross
My debt to pay
From the cross to the grave
From the grave to the sky
Lord, I lift Your name on high`,
    },
    {
      id: 'starter-adonai',
      title: 'Adonai',
      artist: 'Youth Worship',
      category: 'Worship',
      language: 'English',
      keySignature: 'D',
      tags: ['medley', 'youth', 'adoration'],
      favorite: true,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 1,
      updatedAt: SEED_TIMESTAMP + 1,
      rawLyrics: `[Verse 1]
Casting crowns
Lifting hands
Bowing hearts
Is all we've come to do

[Chorus]
Adonai, Adonai, Adonai
You reign on high
We will rise in Your name
Adonai, You reign on high`,
    },
    {
      id: 'starter-excess-love',
      title: 'Excess Love',
      artist: 'Mercy Chinwo / Youth Worship',
      category: 'Praise',
      language: 'English / Pidgin',
      keySignature: 'F',
      tags: ['medley', 'youth', 'celebration'],
      favorite: false,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 2,
      updatedAt: SEED_TIMESTAMP + 2,
      rawLyrics: `[Chorus]
Jesus, You love me too much, oh
Too much, oh, too much, oh, excess love, oh
Jesus, You love me too much, oh
Too much, oh, too much, oh, excess love, oh

[Repeat]
Jesus, You love me too much, oh
Too much, oh, too much, oh, excess love, oh
Jesus, You love me too much, oh
Too much, oh, too much, oh, excess love, oh`,
    },
    {
      id: 'starter-amazing-grace',
      title: 'Amazing Grace',
      artist: 'John Newton (Public Domain)',
      category: 'Worship',
      language: 'English',
      keySignature: 'G',
      tags: ['hymn', 'grace', 'altar-call'],
      favorite: true,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 3,
      updatedAt: SEED_TIMESTAMP + 3,
      rawLyrics: `[Verse 1]
Amazing grace, how sweet the sound
That saved a wretch like me
I once was lost, but now am found
Was blind, but now I see

[Verse 2]
'Twas grace that taught my heart to fear
And grace my fears relieved
How precious did that grace appear
The hour I first believed

[Verse 3]
Through many dangers, toils and snares
I have already come
'Tis grace has brought me safe thus far
And grace will lead me home

[Verse 4]
When we've been there ten thousand years
Bright shining as the sun
We've no less days to sing God's praise
Than when we first begun`,
    },
    {
      id: 'starter-holy-holy-holy',
      title: 'Holy, Holy, Holy',
      artist: 'Reginald Heber (Public Domain)',
      category: 'Worship',
      language: 'English',
      keySignature: 'D',
      tags: ['hymn', 'adoration', 'opener'],
      favorite: false,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 4,
      updatedAt: SEED_TIMESTAMP + 4,
      rawLyrics: `[Verse 1]
Holy, holy, holy! Lord God Almighty
Early in the morning our song shall rise to Thee
Holy, holy, holy, merciful and mighty
God in three Persons, blessed Trinity

[Verse 2]
Holy, holy, holy! All the saints adore Thee
Casting down their golden crowns around the glassy sea
Cherubim and seraphim falling down before Thee
Which wert, and art, and evermore shalt be

[Verse 3]
Holy, holy, holy! Lord God Almighty
All Thy works shall praise Thy name in earth and sky and sea
Holy, holy, holy, merciful and mighty
God in three Persons, blessed Trinity`,
    },
    {
      id: 'starter-blessed-assurance',
      title: 'Blessed Assurance',
      artist: 'Fanny Crosby (Public Domain)',
      category: 'Praise',
      language: 'English',
      keySignature: 'D',
      tags: ['hymn', 'assurance', 'chorus'],
      favorite: false,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 5,
      updatedAt: SEED_TIMESTAMP + 5,
      rawLyrics: `[Verse 1]
Blessed assurance, Jesus is mine
Oh, what a foretaste of glory divine
Heir of salvation, purchase of God
Born of His Spirit, washed in His blood

[Chorus]
This is my story, this is my song
Praising my Savior all the day long
This is my story, this is my song
Praising my Savior all the day long

[Verse 2]
Perfect submission, all is at rest
I in my Savior am happy and blest
Watching and waiting, looking above
Filled with His goodness, lost in His love`,
    },
    {
      id: 'starter-it-is-well',
      title: 'It Is Well With My Soul',
      artist: 'Horatio Spafford (Public Domain)',
      category: 'Special Song',
      language: 'English',
      keySignature: 'C',
      tags: ['hymn', 'peace', 'altar-call'],
      favorite: true,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 6,
      updatedAt: SEED_TIMESTAMP + 6,
      rawLyrics: `[Verse 1]
When peace like a river attendeth my way
When sorrows like sea billows roll
Whatever my lot, Thou hast taught me to say
It is well, it is well with my soul

[Chorus]
It is well with my soul
It is well, it is well with my soul

[Verse 2]
My sin, oh the bliss of this glorious thought
My sin, not in part, but the whole
Is nailed to the cross, and I bear it no more
Praise the Lord, praise the Lord, O my soul

[Verse 3]
And Lord, haste the day when my faith shall be sight
The clouds be rolled back as a scroll
The trump shall resound, and the Lord shall descend
Even so, it is well with my soul`,
    },
    {
      id: 'starter-all-hail-the-power',
      title: "All Hail the Power of Jesus' Name",
      artist: 'Edward Perronet (Public Domain)',
      category: 'Praise',
      language: 'English',
      keySignature: 'G',
      tags: ['hymn', 'coronation', 'opener'],
      favorite: false,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 7,
      updatedAt: SEED_TIMESTAMP + 7,
      rawLyrics: `[Verse 1]
All hail the power of Jesus' name
Let angels prostrate fall
Bring forth the royal diadem
And crown Him Lord of all

[Verse 2]
Ye chosen seed of Israel's race
Ye ransomed from the fall
Hail Him who saves you by His grace
And crown Him Lord of all

[Verse 3]
O that with yonder sacred throng
We at His feet may fall
We'll join the everlasting song
And crown Him Lord of all`,
    },
    {
      id: 'starter-crown-him',
      title: 'Crown Him with Many Crowns',
      artist: 'Matthew Bridges (Public Domain)',
      category: 'Special Song',
      language: 'English',
      keySignature: 'D',
      tags: ['hymn', 'majesty', 'youth'],
      favorite: false,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 8,
      updatedAt: SEED_TIMESTAMP + 8,
      rawLyrics: `[Verse 1]
Crown Him with many crowns
The Lamb upon His throne
Hark how the heavenly anthem drowns
All music but its own

[Verse 2]
Awake, my soul, and sing
Of Him who died for thee
And hail Him as thy matchless King
Through all eternity

[Verse 3]
Crown Him the Lord of love
Behold His hands and side
Rich wounds, yet visible above
In beauty glorified`,
    },
    {
      id: 'starter-joyful-joyful',
      title: 'Joyful, Joyful, We Adore Thee',
      artist: 'Henry van Dyke (Public Domain)',
      category: 'Praise',
      language: 'English',
      keySignature: 'G',
      tags: ['hymn', 'celebration', 'opener'],
      favorite: false,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 9,
      updatedAt: SEED_TIMESTAMP + 9,
      rawLyrics: `[Verse 1]
Joyful, joyful, we adore Thee
God of glory, Lord of love
Hearts unfold like flowers before Thee
Opening to the sun above

[Verse 2]
Melt the clouds of sin and sadness
Drive the dark of doubt away
Giver of immortal gladness
Fill us with the light of day

[Verse 3]
Mortals, join the happy chorus
Which the morning stars began
Father love is reigning o'er us
Brother love binds man to man`,
    },
    {
      id: 'starter-imela-igbo',
      title: 'Imela, Imela',
      artist: 'Traditional Nigerian Worship',
      category: 'Praise',
      language: 'Igbo',
      keySignature: 'G',
      tags: ['igbo', 'nigerian', 'thanksgiving', 'chorus'],
      favorite: true,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 10,
      updatedAt: SEED_TIMESTAMP + 10,
      rawLyrics: `[Chorus]
Imela, Imela, Okaka
Chineke, Ị dị mma
Imela, Imela, Eze ndị eze
Ebube gị jupụtara ụwa

[Repeat]
Anyị na-aja gị mma
Chukwu nna anyị, Imela
Ọ dịghị onye dị ka gị
Chineke ị dị ebube`,
    },
    {
      id: 'starter-olorun-tobi',
      title: 'Ọlọ́run Tóbí',
      artist: 'Traditional Nigerian Worship',
      category: 'Worship',
      language: 'Yoruba',
      keySignature: 'D',
      tags: ['yoruba', 'nigerian', 'adoration', 'chorus'],
      favorite: true,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 11,
      updatedAt: SEED_TIMESTAMP + 11,
      rawLyrics: `[Chorus]
Ọlọ́run tóbí, Kábíyèsí Ọba àwọn ọba
Ẹ ṣé, Olúwa, a dúpẹ́ lọ́wọ́ rẹ
Ọlọ́run mímọ́, ògo ní fún orúkọ rẹ

[Verse 1]
Olódùmarè, kò sí ẹlòmíràn bíi rẹ
Àwọn áńgẹ́lì ń kọrin ìyìn sí ọ
Ọlọ́run tóbí, Kábíyèsí`,
    },
    {
      id: 'starter-nagode-hausa',
      title: 'Na Gode Ubangiji',
      artist: 'Traditional Nigerian Worship',
      category: 'Worship',
      language: 'Hausa',
      keySignature: 'F',
      tags: ['hausa', 'nigerian', 'thanksgiving', 'chorus'],
      favorite: false,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 12,
      updatedAt: SEED_TIMESTAMP + 12,
      rawLyrics: `[Chorus]
Na gode, na gode, Ubangiji Yesu
Ɗaukaka da yabo su tabbata gare ka
Kai ne Sarki mai tsarki, mai ƙauna duka

[Repeat]
Mun ba ka girma da yabo
Ubangiji Allah, na gode maka`,
    },
    {
      id: 'starter-hakuna-mungu-swahili',
      title: 'Hakuna Mungu Kama Wewe',
      artist: 'East African Worship Chorus',
      category: 'Praise',
      language: 'Swahili',
      keySignature: 'G',
      tags: ['swahili', 'east-africa', 'praise', 'chorus'],
      favorite: false,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 13,
      updatedAt: SEED_TIMESTAMP + 13,
      rawLyrics: `[Chorus]
Hakuna Mungu kama Wewe
Bwana wa mabwana, Mfalme wa wafalme
Hakuna Mungu kama Wewe

[Repeat]
Asante Yesu, tunakusifu
Utukufu wote ni wako milele`,
    },
    {
      id: 'starter-siyabonga-zulu',
      title: 'Siyabonga Jesu',
      artist: 'Southern African Worship Chorus',
      category: 'Special Song',
      language: 'Zulu',
      keySignature: 'C',
      tags: ['zulu', 'south-africa', 'thanksgiving', 'chorus'],
      favorite: false,
      usageCount: 0,
      source: 'built-in',
      createdAt: SEED_TIMESTAMP + 14,
      updatedAt: SEED_TIMESTAMP + 14,
      rawLyrics: `[Chorus]
Siyabonga Jesu, siyabonga Nkosi
Nkulunkulu wethu ongcwele
Siyakudumisa ngezinhliziyo zethu

[Repeat]
Inkazimulo ingeyakho kuphela
Siyabonga Jesu, Amen`,
    },
  ];
}
