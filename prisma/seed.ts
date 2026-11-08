import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { encryptSecret, hashPassword, hashToken, randomToken } from '../lib/crypto';

const db = new PrismaClient();

const DEMO_EMAIL = 'demo@katha.events';
const DEMO_PASSWORD = 'demo1234';
const DEMO_SHARE_SLUG = 'aarav-weds-meher-demo';
const CORPORATE_SHARE_SLUG = 'the-long-table-demo';
const DRAFT_SHARE_SLUG = 'maya-turns-seven-demo';

type GuestSeed = {
  name: string;
  phone?: string;
  side: 'BRIDE' | 'GROOM' | 'FAMILY' | 'FRIENDS' | 'WORK' | 'OTHER';
  groupName: string;
  plusOnes: number;
  status: 'PENDING' | 'OPENED' | 'ATTENDING' | 'DECLINED' | 'MAYBE';
  meal?: string;
  note?: string;
  rsvpMessage?: string;
  fixedToken?: string;
};

function makeGuestSeedData(seed: GuestSeed) {
  const token = seed.fixedToken ?? randomToken(18);
  const invitedEvents = JSON.stringify(['Mehndi', 'Haldi', 'The Wedding']);
  return {
    name: seed.name,
    phone: seed.phone ?? null,
    groupName: seed.groupName,
    side: seed.side,
    plusOnesAllowed: seed.plusOnes,
    status: seed.status,
    mealPreference: seed.meal ?? null,
    notes: seed.note ?? null,
    invitedEvents,
    tokenHash: hashToken(token),
    tokenEnc: encryptSecret(token)
  };
}

async function main() {
  console.log('Clearing previous demo account…');
  await db.user.deleteMany({ where: { email: DEMO_EMAIL } });

  const user = await db.user.create({
    data: {
      email: DEMO_EMAIL,
      name: 'Meher Kapoor',
      phone: '+919820012345',
      passwordHash: hashPassword(DEMO_PASSWORD),
      role: 'HOST'
    }
  });

  // 4:00 PM IST — the baraat is the first item on the published agenda.
  const weddingStarts = new Date('2026-12-14T10:30:00.000Z');
  const weddingEnds = new Date('2026-12-15T16:00:00.000Z');

  const wedding = await db.event.create({
    data: {
      ownerId: user.id,
      slug: 'aarav-meher-wedding-demo',
      title: 'Aarav & Meher',
      type: 'WEDDING',
      tagline: 'Are getting married — and saving you a seat.',
      hosts: JSON.stringify(['Aarav Khanna', 'Meher Kapoor']),
      story:
        'It started with a shared table at a friend’s Diwali dinner, two plates of biryani and a conversation that refused to end.\n\nFive years, four cities and one very persistent dadi later, we are finally putting it on paper. We would love for you to be in the room when we say yes — under the old gulmohar tree where Aarav first tried to impress Meher with a terrible shayari.\n\nCome for the pheras, stay for the kulfi, and please bring your dancing shoes.',
      startsAt: weddingStarts,
      endsAt: weddingEnds,
      timezone: 'Asia/Kolkata',
      venueName: 'The Courtyard, Rambagh Palace',
      address: 'Bhawani Singh Road, Rambagh',
      city: 'Jaipur',
      mapUrl: 'https://www.google.com/maps/search/?api=1&query=Rambagh+Palace+Jaipur',
      language: 'en',
      status: 'PUBLISHED',
      plan: 'UTSAV',
      invitation: {
        create: {
          templateSlug: 'gulmohar',
          shareSlug: DEMO_SHARE_SLUG,
          published: true,
          publishedAt: new Date('2026-09-01T08:00:00.000Z'),
          allowRsvp: true,
          allowWishes: true,
          allowGifts: true,
          rsvpDeadline: new Date('2026-11-25T18:29:00.000Z'),
          viewCount: 486,
          message:
            'With the blessings of our families and the memory of every person who brought us here, we invite you to witness the beginning of our next chapter.',
          design: JSON.stringify({
            eyebrow: 'Together with our families',
            message:
              'With the blessings of our families and the memory of every person who brought us here, we invite you to witness the beginning of our next chapter.',
            dressCode: 'Indian festive — ivory, marigold, or a bold jewel tone. Comfortable shoes strongly advised.',
            hashtag: '#AaravWedsMeher',
            quote: 'A lifetime of ordinary days, chosen together.',
            agenda: [
              { time: '4:00 PM', title: 'Baraat & welcome chai', note: 'Dhol, marigolds, and the longest front lawn in Jaipur.' },
              { time: '7:00 PM', title: 'The pheras', note: 'Under the old gulmohar tree. Please be seated by 6:40 PM.' },
              { time: '9:00 PM', title: 'Dinner under the stars', note: 'Rajasthani thali, a chaat counter, and very good kulfi.' },
              { time: '11:00 PM', title: 'The dance floor', note: 'Song requests at the guest book. Requests are not guaranteed.' }
            ]
          })
        }
      }
    },
    include: { invitation: true }
  });

  const guestSeeds: GuestSeed[] = [
    {
      name: 'Rohan Mehta',
      phone: '+919820045678',
      side: 'FRIENDS',
      groupName: 'The Bombay gang',
      plusOnes: 1,
      status: 'ATTENDING',
      meal: 'Vegetarian',
      rsvpMessage: 'Wouldn’t miss it for the world. Saving a dance for the sangeet.',
      fixedToken: 'demo-guest-rohan-2026'
    },
    {
      name: 'Ananya Iyer',
      phone: '+919845011223',
      side: 'FAMILY',
      groupName: 'Meher’s cousins',
      plusOnes: 0,
      status: 'ATTENDING',
      meal: 'Jain',
      rsvpMessage: 'I have already planned my outfit. See you there!'
    },
    {
      name: 'Vikram Rao',
      phone: '+919900112233',
      side: 'GROOM',
      groupName: 'Aarav’s college',
      plusOnes: 1,
      status: 'ATTENDING',
      meal: 'Non-vegetarian',
      rsvpMessage: 'Coming with Sana. Keeping the speech under four minutes, promise.'
    },
    {
      name: 'Farah Sheikh',
      phone: '+919833445566',
      side: 'FRIENDS',
      groupName: 'The Bombay gang',
      plusOnes: 1,
      status: 'ATTENDING',
      meal: 'Non-vegetarian',
      rsvpMessage: 'Finally! Cannot wait to celebrate you two.'
    },
    {
      name: 'Devika Nair',
      phone: '+919811223344',
      side: 'WORK',
      groupName: 'Studio table',
      plusOnes: 0,
      status: 'ATTENDING',
      meal: 'Vegetarian',
      rsvpMessage: 'Wouldn’t miss the pheras.'
    },
    {
      name: 'Aditya Kulkarni',
      phone: '+919922334455',
      side: 'FAMILY',
      groupName: 'Pune family',
      plusOnes: 2,
      status: 'ATTENDING',
      meal: 'Vegetarian',
      rsvpMessage: 'Three of us are coming. One is already practising the bhangra.'
    },
    {
      name: 'Kamla Kapoor',
      phone: '+919812003344',
      side: 'FAMILY',
      groupName: 'Dadi’s contingent',
      plusOnes: 0,
      status: 'ATTENDING',
      meal: 'Jain',
      rsvpMessage: 'Blessings to both children. I will bring the shagun.'
    },
    {
      name: 'Zoya Ali',
      phone: '+919833001122',
      side: 'FRIENDS',
      groupName: 'The Bombay gang',
      plusOnes: 1,
      status: 'ATTENDING',
      meal: 'Non-vegetarian'
    },
    {
      name: 'Kabir Sethi',
      phone: '+919810223344',
      side: 'GROOM',
      groupName: 'Aarav’s college',
      plusOnes: 0,
      status: 'ATTENDING',
      meal: 'Non-vegetarian'
    },
    {
      name: 'Rhea D’Souza',
      phone: '+919820556677',
      side: 'WORK',
      groupName: 'Studio table',
      plusOnes: 1,
      status: 'ATTENDING',
      meal: 'Vegan',
      rsvpMessage: 'Coming with my camera. Expect a very good photo dump.'
    },
    {
      name: 'Arjun Bhatia',
      phone: '+919900778899',
      side: 'FRIENDS',
      groupName: 'The Bombay gang',
      plusOnes: 1,
      status: 'PENDING'
    },
    {
      name: 'Priya Menon',
      phone: '+919845667788',
      side: 'WORK',
      groupName: 'Studio table',
      plusOnes: 0,
      status: 'PENDING'
    },
    {
      name: 'Neel Shah',
      phone: '+919820334455',
      side: 'FRIENDS',
      groupName: 'College',
      plusOnes: 0,
      status: 'PENDING'
    },
    {
      name: 'Tara Joshi',
      phone: '+919833889900',
      side: 'FAMILY',
      groupName: 'Meher’s cousins',
      plusOnes: 1,
      status: 'PENDING'
    },
    {
      name: 'Sameer Qureshi',
      phone: '+919811445566',
      side: 'GROOM',
      groupName: 'Aarav’s college',
      plusOnes: 0,
      status: 'PENDING'
    },
    {
      name: 'Naina Kapoor',
      phone: '+919820667788',
      side: 'FAMILY',
      groupName: 'Delhi family',
      plusOnes: 2,
      status: 'PENDING'
    },
    {
      name: 'Ishaan Verma',
      phone: '+919900221133',
      side: 'WORK',
      groupName: 'Studio table',
      plusOnes: 1,
      status: 'PENDING'
    },
    {
      name: 'Lekha Pillai',
      phone: '+919845112233',
      side: 'FRIENDS',
      groupName: 'The Bombay gang',
      plusOnes: 0,
      status: 'PENDING'
    },
    {
      name: 'Mihir Chatterjee',
      phone: '+919833776655',
      side: 'WORK',
      groupName: 'Studio table',
      plusOnes: 1,
      status: 'OPENED'
    },
    {
      name: 'Aisha Khan',
      phone: '+919820998877',
      side: 'FRIENDS',
      groupName: 'The Bombay gang',
      plusOnes: 1,
      status: 'MAYBE',
      meal: 'Non-vegetarian',
      rsvpMessage: 'Trying to move a shoot. Will confirm by the 20th.'
    },
    {
      name: 'Nikhil Bansal',
      phone: '+919811998877',
      side: 'GROOM',
      groupName: 'Aarav’s college',
      plusOnes: 0,
      status: 'MAYBE',
      meal: 'Vegetarian',
      rsvpMessage: 'Possibly in Delhi that week. Keeping my fingers crossed.'
    },
    {
      name: 'Shreya Ghosh',
      phone: '+919900443322',
      side: 'WORK',
      groupName: 'Studio table',
      plusOnes: 0,
      status: 'MAYBE',
      rsvpMessage: 'Would love to come. Checking flights tonight.'
    },
    {
      name: 'Rahul Deshpande',
      phone: '+919820112211',
      side: 'FRIENDS',
      groupName: 'College',
      plusOnes: 0,
      status: 'DECLINED',
      rsvpMessage: 'Away in Singapore for work. Sending all my love and a very large gift.'
    },
    {
      name: 'Kavita Rao',
      phone: '+919845334455',
      side: 'FAMILY',
      groupName: 'Pune family',
      plusOnes: 0,
      status: 'DECLINED',
      rsvpMessage: 'So sad to miss it. Will call you both from Toronto.'
    }
  ];

  const createdGuests: Array<{ id: string; name: string; status: string }> = [];

  for (const seed of guestSeeds) {
    const guest = await db.guest.create({
      data: {
        eventId: wedding.id,
        ...makeGuestSeedData(seed),
        rsvp:
          seed.status === 'ATTENDING' || seed.status === 'DECLINED' || seed.status === 'MAYBE'
            ? {
                create: {
                  response: seed.status,
                  attendees:
                    seed.status === 'ATTENDING'
                      ? 1 + (seed.plusOnes > 0 ? 1 : 0)
                      : 1,
                  mealPreference: seed.meal ?? null,
                  message: seed.rsvpMessage ?? null
                }
              }
            : undefined
      }
    });
    createdGuests.push({ id: guest.id, name: guest.name, status: guest.status });
  }

  console.log(`Created ${createdGuests.length} demo guests.`);

  const wishSeeds = [
    {
      guestName: 'Rhea D’Souza',
      message:
        'I have watched you two build a life with such tenderness — the kind that shows up in chai refills and shared umbrellas. May it always be this easy to come home to each other.',
      daysAgo: 1
    },
    {
      guestName: 'Kamla Kapoor',
      message:
        'Aarav, you were the child who asked a hundred questions. Meher, you are the answer. Blessings and a lifetime of good health to you both.',
      daysAgo: 2
    },
    {
      guestName: 'Vikram Rao',
      message:
        'To the couple who once argued for forty minutes about whether the ocean is blue or grey. May every argument end with dinner. Love you both.',
      daysAgo: 3
    },
    {
      guestName: 'Ananya Iyer',
      message:
        'Meher, I hope your home is always full of loud cousins, too many shoes at the door, and the smell of something good in the kitchen.',
      daysAgo: 4
    },
    {
      guestName: 'Farah Sheikh',
      message:
        'Here’s to the late-night drives, the terrible playlists, and a love story that makes the rest of us believe in the good stuff. Go gently.',
      daysAgo: 5
    },
    {
      guestName: 'Devika Nair',
      message:
        'May your partnership be equal parts poetry and paperwork. And may you always be each other’s favourite person in the room.',
      daysAgo: 6
    },
    {
      guestName: 'Zoya Ali',
      message:
        'The best decision Aarav ever made was learning to cook for you, Meher. The second best was putting a ring on it. Wishing you a lifetime of full plates.',
      daysAgo: 7
    },
    {
      guestName: 'Kabir Sethi',
      message:
        'From hostel mess food to a wedding feast. What a glow-up. So happy for you both — see you on the dance floor.',
      daysAgo: 8
    }
  ];

  for (const wish of wishSeeds) {
    await db.wish.create({
      data: {
        eventId: wedding.id,
        guestName: wish.guestName,
        message: wish.message,
        approved: true,
        createdAt: new Date(Date.now() - wish.daysAgo * 86_400_000)
      }
    });
  }

  await db.wish.create({
    data: {
      eventId: wedding.id,
      guestName: 'Aisha Khan',
      message: 'Dropping by just to say: you two are made for each other. Will confirm soon!',
      approved: false
    }
  });

  await db.gift.createMany({
    data: [
      {
        eventId: wedding.id,
        guestName: 'Farah Sheikh',
        amountCents: 510000,
        currency: 'INR',
        message: 'For the honeymoon fund. Buy yourselves one ridiculously expensive dinner.',
        provider: 'DEMO',
        providerOrderId: 'demo_seed_gift_farah',
        status: 'PAID'
      },
      {
        eventId: wedding.id,
        guestName: 'Vikram Rao',
        amountCents: 210000,
        currency: 'INR',
        message: 'A little something for the new house. Use it for the good cushions.',
        provider: 'DEMO',
        providerOrderId: 'demo_seed_gift_vikram',
        status: 'PAID'
      }
    ]
  });

  const checkinCandidates = createdGuests.filter((guest) =>
    ['Rohan Mehta', 'Ananya Iyer', 'Aditya Kulkarni'].includes(guest.name)
  );
  for (const [index, guest] of checkinCandidates.entries()) {
    await db.checkIn.create({
      data: {
        guestId: guest.id,
        eventId: wedding.id,
        checkedInAt: new Date(Date.now() - (index + 1) * 15 * 60_000),
        checkedInBy: 'Meher Kapoor',
        note: index === 0 ? 'Aisle seat, arrived early' : undefined
      }
    });
  }

  await db.order.create({
    data: {
      userId: user.id,
      eventId: wedding.id,
      plan: 'UTSAV',
      amountCents: 199900,
      currency: 'INR',
      status: 'PAID',
      provider: 'DEMO',
      providerOrderId: 'demo_seed_order_utsav',
      providerPaymentId: 'demo_seed_payment_utsav'
    }
  });

  await db.messageLog.createMany({
    data: [
      {
        eventId: wedding.id,
        userId: user.id,
        channel: 'WHATSAPP',
        template: 'guest-invite',
        to: '+919820045678',
        status: 'DEMO'
      },
      {
        eventId: wedding.id,
        userId: user.id,
        channel: 'WHATSAPP',
        template: 'guest-invite',
        to: '+919845011223',
        status: 'DEMO'
      }
    ]
  });

  // ————————————————————————————————————————————————————————————————
  // A second published event, so the dashboard shows an all-events product.
  // ————————————————————————————————————————————————————————————————

  const corporate = await db.event.create({
    data: {
      ownerId: user.id,
      slug: 'the-long-table-demo',
      title: 'The Long Table',
      type: 'CORPORATE',
      tagline: 'An evening for people who build things.',
      hosts: JSON.stringify(['Katha Studio']),
      story:
        'Once a year we put away the decks, turn off the notifications, and sit down to dinner with the people who make the work worth doing.\n\nThis year’s table is longer. Bring a colleague, an idea, and an appetite.',
      startsAt: new Date('2027-02-12T13:30:00.000Z'),
      endsAt: new Date('2027-02-12T17:30:00.000Z'),
      timezone: 'Asia/Kolkata',
      venueName: 'Warehouse 9',
      address: 'Kalachowki, Lower Parel',
      city: 'Mumbai',
      status: 'PUBLISHED',
      plan: 'ATELIER',
      invitation: {
        create: {
          templateSlug: 'studio-27',
          shareSlug: CORPORATE_SHARE_SLUG,
          published: true,
          publishedAt: new Date('2026-10-10T08:00:00.000Z'),
          allowRsvp: true,
          allowWishes: false,
          allowGifts: false,
          viewCount: 94,
          message:
            'The table is set for the people who make the work worth doing. Join us for one long, unhurried evening.',
          design: JSON.stringify({
            eyebrow: 'Katha Studio presents',
            message:
              'The table is set for the people who make the work worth doing. Join us for one long, unhurried evening.',
            dressCode: 'Smart casual. No ties required, no sneakers discouraged.',
            hashtag: '#TheLongTable',
            agenda: [
              { time: '7:00 PM', title: 'Arrival & aperitivo', note: 'A drink, a name tag, and no icebreakers.' },
              { time: '7:45 PM', title: 'Dinner is served', note: 'One long table, four courses, no speeches longer than three minutes.' },
              { time: '9:30 PM', title: 'The open mic', note: 'Bring a story, a question, or a very short song.' }
            ]
          })
        }
      }
    }
  });

  const corporateGuests = [
    { name: 'Nikhil Bansal', status: 'ATTENDING' as const, company: 'Northstar' },
    { name: 'Priya Menon', status: 'ATTENDING' as const, company: 'Paper & Co.' },
    { name: 'Devika Nair', status: 'ATTENDING' as const, company: 'Katha Studio' },
    { name: 'Ishaan Verma', status: 'PENDING' as const, company: 'Loom' },
    { name: 'Tara Joshi', status: 'PENDING' as const, company: 'Marigold' },
    { name: 'Rhea D’Souza', status: 'ATTENDING' as const, company: 'Freelance' },
    { name: 'Sameer Qureshi', status: 'DECLINED' as const, company: 'Salt' },
    { name: 'Lekha Pillai', status: 'ATTENDING' as const, company: 'Katha Studio' }
  ];

  for (const seed of corporateGuests) {
    await db.guest.create({
      data: {
        eventId: corporate.id,
        ...makeGuestSeedData({
          name: seed.name,
          side: 'WORK',
          groupName: seed.company,
          plusOnes: 0,
          status: seed.status
        }),
        rsvp:
          seed.status === 'ATTENDING' || seed.status === 'DECLINED'
            ? { create: { response: seed.status, attendees: 1 } }
            : undefined
      }
    });
  }

  await db.order.create({
    data: {
      userId: user.id,
      eventId: corporate.id,
      plan: 'ATELIER',
      amountCents: 499900,
      currency: 'INR',
      status: 'PAID',
      provider: 'DEMO',
      providerOrderId: 'demo_seed_order_atelier',
      providerPaymentId: 'demo_seed_payment_atelier'
    }
  });

  // ————————————————————————————————————————————————————————————————
  // A draft birthday invite, so the studio has something unfinished to open.
  // ————————————————————————————————————————————————————————————————

  await db.event.create({
    data: {
      ownerId: user.id,
      slug: 'maya-turns-seven-demo',
      title: 'Maya turns 7',
      type: 'BIRTHDAY',
      tagline: 'Bring a wish, leave with cake.',
      hosts: JSON.stringify(['Naina Kapoor', 'Rohan Kapoor']),
      story:
        'Maya has requested a mango cake, a treasure hunt, and “no boring uncles”. We are working on two of the three.\n\nCome for the afternoon, stay for the cake. Grown-ups are welcome too.',
      startsAt: new Date('2027-05-03T06:00:00.000Z'),
      endsAt: new Date('2027-05-03T10:00:00.000Z'),
      timezone: 'Asia/Kolkata',
      venueName: 'The Garden Room',
      address: '12 Pali Hill, Bandra West',
      city: 'Mumbai',
      status: 'DRAFT',
      plan: 'FREE',
      invitation: {
        create: {
          templateSlug: 'mango-season',
          shareSlug: DRAFT_SHARE_SLUG,
          published: false,
          allowRsvp: true,
          allowWishes: true,
          allowGifts: false,
          message:
            'Our favourite small person is turning seven. There will be mango cake, a treasure hunt, and at least one uncle behaving badly.',
          design: JSON.stringify({
            eyebrow: 'You are invited to',
            dressCode: 'Come ready to run around. Sunscreen provided.',
            hashtag: '#MayaTurnsSeven',
            agenda: [
              { time: '3:30 PM', title: 'Cake, obviously', note: 'Mango, because she has standards.' },
              { time: '4:00 PM', title: 'The treasure hunt', note: 'Teams will be assigned by Maya. No appeals.' },
              { time: '5:30 PM', title: 'Dinner in the garden', note: 'Pizza for the small people, chaat for the tall ones.' }
            ]
          })
        }
      }
    }
  });

  await db.user.create({
    data: {
      email: 'studio@katha.events',
      name: 'Katha Studio',
      passwordHash: hashPassword('studio1234'),
      role: 'HOST'
    }
  }).catch(() => null);

  console.log('');
  console.log('Katha demo data is ready.');
  console.log(`  Host login:  ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  console.log(`  Wedding:     /i/${DEMO_SHARE_SLUG}`);
  console.log(`  Guest link:  /i/${DEMO_SHARE_SLUG}?g=demo-guest-rohan-2026`);
  console.log(`  Corporate:   /i/${CORPORATE_SHARE_SLUG}`);
  console.log(`  Draft:       /studio (sign in, then open “Maya turns 7”)`);
  console.log(`  Check-in:    /checkin/demo-guest-rohan-2026`);
  console.log('');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
