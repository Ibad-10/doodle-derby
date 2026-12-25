// How near a wrong guess is to the answer, 0 to 100: spelling, plus meaning from the hand-written lists below.
// Only for the room server. In the game's own files it would give answers away.

// A number is the score of the words after it, _ is a space. 100: another word for the same thing.
const WORDS: Record<string, string> = {
  sun: '100 sunshine sunrise sunset 90 star 80 moon light 70 sky day daylight planet summer 60 sunflower heat fire lamp light_bulb rainbow 50 cloud weather yellow beach warm hot 40 flower lion wheel ball circle orange 30 sunglasses space rain lemon gear',
  'ice cream': '100 ice_cream_cone icecream gelato cornet 90 cone frozen_yogurt sundae sorbet 80 lollipop popsicle ice_lolly milkshake 70 cupcake cream dessert whipped_cream 60 waffle cake sweet candy yogurt vanilla 50 donut chocolate ice cookie pudding strawberry 40 pizza milk summer snack 30 carrot snow cold beach triangle cherry',
  star: '100 starfish 90 sun pentagram shooting_star 80 moon planet comet meteor asterisk 70 sky night space galaxy snowflake 60 sheriff badge sparkle twinkle firework 50 flower leaf light triangle shape 40 rocket christmas flag medal lightning 30 wand crown magic fairy cross',
  tree: '100 oak oak_tree apple_tree 92 bush palm_tree pine fir maple birch willow 80 forest plant christmas_tree wood trunk 70 branch leaf broccoli shrub log 60 flower mushroom jungle park garden bonsai 50 cloud grass cactus nature root 40 apple bird nest squirrel treehouse 30 umbrella cotton_candy owl hair',
  flower: '100 daisy blossom 92 rose tulip sunflower lily daffodil poppy 85 petal bouquet orchid dandelion 75 plant garden rosebush bloom clover 60 leaf tree bee bush cactus 50 butterfly sun grass vase spring lollipop 40 star windmill fan pinwheel 30 snowflake wheel cloud apple mushroom',
  house: '100 home cottage cabin 90 hut bungalow building villa mansion 80 barn shed castle apartment tent church 70 garage school farm palace doghouse 60 door window roof chimney treehouse skyscraper hotel 50 windmill lighthouse shop village birdhouse 40 box garden bridge room 30 mailbox envelope fence bed family',
  apple: '100 bitten_apple 90 pear peach 85 cherry plum tomato orange apricot 75 fruit mango strawberry 65 banana lemon pumpkin pomegranate melon grapes 55 worm leaf pie watermelon 50 tree orchard juice potato 40 vegetable carrot food teacher 30 ball heart balloon radish phone',
  banana: '100 plantain 85 mango lemon 75 fruit pineapple melon coconut 70 monkey apple pear orange 60 cucumber chilli corn zucchini 55 moon peel smile yellow 50 sausage hot_dog boomerang gorilla milkshake 40 eggplant carrot croissant jungle bean 30 canoe boat phone sock snake leaf',
  fish: '100 goldfish 92 salmon trout tuna carp cod 85 shark clownfish piranha pufferfish 75 whale dolphin eel sardine 65 fishbowl aquarium fin seahorse shrimp 55 sea ocean octopus crab turtle lobster 45 boat submarine frog fishing water sushi 35 bird bow snake leaf eye balloon',
  cat: '100 kitten kitty 90 tiger lion panther leopard lynx cheetah 80 fox dog puppy wolf jaguar 70 rabbit mouse raccoon pet 60 bear hamster bat owl squirrel 50 paw whiskers milk animal pig cow 40 yarn witch bird rat koala 30 fish devil mask monkey panda horse',
  snake: '100 python cobra viper serpent 90 anaconda rattlesnake 85 worm eel 75 lizard crocodile alligator gecko 65 dragon caterpillar slug snail 55 turtle frog dinosaur tail 50 rope poison desert jungle fang 40 river scarf string hose ladder 30 swan branch giraffe elephant snout road',
  car: '100 automobile sports_car taxi cab 92 van jeep police_car racing_car limousine 85 truck bus tractor 75 ambulance fire_engine motorbike campervan 65 bicycle train scooter wheel pram 55 engine garage road helicopter boat airplane 45 traffic_light driver roller_skate skateboard cart 30 toy boot house snail computer_mouse',
  umbrella: '100 parasol brolly 85 rain raincoat 70 parachute storm mushroom jellyfish 60 cloud tent hat 55 beach beach_umbrella sunshade lamp 50 walking_stick cane puddle weather wellies 40 tree cupcake boots hot_air_balloon coat 30 golf hook fan igloo pie bat',
  snowman: '100 snow_man snowwoman snow_person 85 snowball snowflake 75 snow winter ice olaf 65 santa penguin yeti scarecrow 60 person christmas hat carrot 50 scarf igloo polar_bear sledge skiing elf 40 robot teddy_bear bear man peanut bowling_pin 30 doll ghost duck gingerbread_man mountain',
  cloud: '100 rain_cloud clouds 85 rain storm thunder fog mist 75 sky smoke lightning snow 65 sun rainbow weather steam 60 sheep cotton_wool cotton_candy wind tornado 50 bush tree umbrella moon hail 45 popcorn foam cauliflower pillow 35 brain airplane puddle dream 30 splat bird hair flower',
  moon: '100 crescent full_moon half_moon crescent_moon 90 planet star 80 sun earth mars asteroid 70 night sky space crater 60 astronaut rocket galaxy comet 55 cheese banana wolf owl 50 cookie cloud ball circle croissant 40 biscuit button pizza alien 30 coin egg donut bed potato sleep',
  rainbow: '100 rain_bow 80 rain sun 70 cloud sky colours colour colors 60 unicorn weather storm arch leprechaun 55 bridge paint sunset pot_of_gold 50 slide tunnel hill horseshoe headphones 40 umbrella flag wifi moon road 30 waterfall onion ladder butterfly bow_tie magnet',
  pizza: '100 pizza_slice slice_of_pizza 85 pepperoni pie calzone 75 cheese pasta garlic_bread lasagne 65 burger sandwich hot_dog quiche taco 60 tomato bread spaghetti cake toast 50 watermelon ice_cream dinner lunch salami mushroom 40 fries chips triangle wheel pancake 30 plate cone strawberry clock oven italy',
  donut: '100 doughnut 85 bagel 75 cookie cake cupcake muffin 70 biscuit croissant pastry pretzel 60 sweet icing waffle pancake dessert candy 50 chocolate pizza bread bun ice_cream sprinkles 40 tyre wheel ring lollipop life_ring 30 eye button plate egg target coin police',
  key: '100 door_key car_key keys 80 lock padlock keyhole 70 door keyring safe 60 car house treasure_chest wrench spanner 55 screwdriver hammer saw drill 50 spoon fork toothbrush comb rake 40 bolt magnifying_glass jail secret lollipop 30 guitar sword music trumpet necklace axe',
  book: '100 open_book notebook novel diary 90 magazine comic newspaper dictionary 80 library page reading story 70 paper map letter bible 60 pencil writing school pen author 50 folder bookshelf menu calendar 45 box laptop card tablet 35 envelope window door butterfly 30 poster toaster wallet fridge',
  envelope: '100 letter mail 90 email post postcard message 80 stamp parcel card mailbox invitation 70 paper postman package 60 note book love_letter 50 pillow address box folder bill 40 purse wallet flag pen gift 30 television window blanket napkin picture house',
  ladder: '100 step_ladder stepladder steps 85 stairs staircase 70 rung climbing scaffolding 60 rope_ladder stool escalator elevator 55 railway train_tracks slide fence 50 roof painter chair firefighter bridge 45 swing tent monkey_bars bunk_bed 40 easel tower snake crane 30 comb chimney bookshelf trousers ruler',
  glasses: '100 spectacles eyeglasses specs reading_glasses 95 sunglasses goggles 80 monocle binoculars contact_lens 65 eye eyes magnifying_glass lens 60 mask face teacher 50 bicycle microscope telescope optician nerd 40 headphones moustache nose bow_tie 30 handcuffs scooter roller_skates bow hat window',
  hat: '100 cap baseball_cap top_hat sun_hat 90 beanie sombrero cowboy_hat fedora helmet 75 crown bonnet turban wig 65 cowboy scarf hair magician 60 head coat clothes gloves 50 witch rabbit umbrella snowman santa 40 shoe mushroom ufo cupcake 30 bell lamp spoon beetle baseball boat',
  't-shirt': '100 shirt tee tee_shirt top jersey 90 blouse sweater jumper polo vest 80 dress jacket hoodie coat 70 clothes pants pyjamas shorts 60 skirt sleeve collar uniform sock 50 hat button swimsuit costume tie 40 body person robot football 30 curtain flag fish star towel',
  sock: '100 socks stocking 85 shoe boot slipper 75 foot mitten glove tights 65 clothes sandal sneaker toes 60 leg christmas_stocking pants 50 scarf hat hockey_stick washing_machine underwear 45 golf_club ankle shirt 40 drawer banana puppet 30 snake elf christmas gift smell letter_l',
  candle: '100 candlestick candles 85 flame fire torch lantern 75 lamp light match wick 70 birthday_cake wax light_bulb 60 lighter firework cake fireplace 50 dark campfire christmas church dynamite 45 lighthouse romantic dinner halloween 40 pencil lipstick chimney rocket 30 finger cup tower bottle paintbrush spa',
  clock: '100 wall_clock alarm_clock 92 watch wristwatch 85 time stopwatch timer sundial 75 hour minute hands 65 alarm hourglass cuckoo_clock 60 compass calendar morning 50 numbers bell school pendulum 40 plate speedometer steering_wheel bomb 35 tower dartboard coin moon 30 pizza face wheel button circle',
  carrot: '100 carrots 85 parsnip radish turnip beetroot 75 vegetable celery potato 65 rabbit cucumber corn chilli onion pepper 60 snowman broccoli pea garden 50 horse salad leaf soup farm 45 orange pineapple strawberry nose 35 ice_cream pencil food root 30 cone squid feather paintbrush shuttlecock rocket',
  mushroom: '100 toadstool shroom fungus champignon 70 umbrella truffle forest 60 fairy gnome mario pixie 55 tree vegetable jellyfish plant 50 hat onion broccoli pizza soup 45 cupcake snail flower moss 40 house lamp poison tent 35 nail hammer bread 30 pear table ghost ladybird bed',
  lollipop: '100 lolly lollypop sucker 90 candy sweet sweets 80 popsicle ice_lolly candy_cane cotton_candy 70 ice_cream bubblegum toffee chocolate 60 cake cookie donut dessert balloon 50 snail tree magnifying_glass rose kids 45 dentist flower mirror 40 sugar stop_sign fan spoon 30 target swirl hypnosis paddle sign',
  cactus: '100 cacti cactuses succulent 75 desert plant thorn 65 aloe tree bush palm_tree 60 flower spike needle hedgehog 55 sand camel cowboy pineapple 50 mexico tequila pot house_plant leaf 40 hand glove seaweed cucumber 35 fork vulture sun hot 30 coral pickle finger scarecrow asparagus',
  'light bulb': '100 lightbulb bulb light lamp 85 torch flashlight lantern 75 electricity idea led candle 65 chandelier switch street_light plug battery 60 sun invention fire edison 50 hot_air_balloon lighthouse bright lightning glow 40 balloon head bottle brain 30 pear mushroom vase onion ear energy',
  pencil: '100 coloured_pencil colored_pencil 92 pen crayon marker felt_tip 80 paintbrush chalk highlighter 70 eraser drawing sharpener writing 65 paper ruler ink pencil_case 60 book school notebook art 50 stick chopsticks quill needle 45 rocket screwdriver sword 40 toothbrush knife candle lipstick 30 carrot bone ruler nail arrow',
  scissors: '100 shears scissor 80 knife clippers razor 70 blade tweezers pliers 60 cut haircut hairdresser barber paper 55 saw axe sword tailor 50 craft fork glue ribbon tools 45 hair chopsticks fabric 40 lobster crab stapler 30 butterfly cherries rabbit propeller windmill dragonfly bow',
  chair: '100 seat armchair 90 stool bench rocking_chair wheelchair 80 sofa couch throne deckchair 70 table desk furniture high_chair 60 bed cushion dining_room 50 swing office ladder school 45 kitchen step cinema 40 toilet piano box 30 boot dog house frame shelf leg',
  cup: '100 mug teacup coffee_cup tea_cup 92 glass goblet beaker 80 tea coffee teapot bowl saucer 70 hot_chocolate cocoa water milk jug 60 kettle bottle drink pot 50 plate spoon trophy juice breakfast 45 cafe bucket beer 40 pan steam vase 30 ear handle basket camera soup',
  lightning: '100 lightning_bolt thunderbolt bolt thunder thunderstorm 85 storm electricity 75 rain cloud flash 70 weather tornado hurricane wind 60 electric_shock power energy zeus thor 50 light sky hail fire danger 40 arrow pikachu harry_potter zigzag battery 30 plug tree rocket river icicle crack',
  butterfly: '100 butterflies 92 moth 80 dragonfly bee caterpillar ladybird 75 insect bug fly 65 fairy wasp beetle wings 60 flower bird cocoon 50 garden hummingbird spring leaf angel 45 net bat mosquito 40 bow bow_tie clover ribbon 30 dress spider mask rainbow scissors heart',
  bird: '100 birdie sparrow robin pigeon 90 crow blackbird seagull parrot chick finch 85 duck chicken eagle dove swan 75 penguin owl flamingo ostrich woodpecker 65 wing feather nest beak turkey 55 egg airplane bat birdhouse 50 butterfly sky tree fly 40 dinosaur worm fish 30 kite dragon bee angel dog',
  dog: '100 puppy pup doggy hound poodle dachshund labrador 85 wolf fox 75 cat kitten coyote hyena 70 pet bear rabbit horse 60 lion pig goat sheep 55 bone paw leash kennel 50 lamb cow donkey deer 45 raccoon mouse hamster 40 bark ball stick tail 30 vet monkey elephant seal walk',
  duck: '100 duckling rubber_duck mallard 90 goose swan 85 bird chick chicken hen 75 seagull pigeon turkey flamingo 65 pond feather beak platypus 60 penguin parrot egg 50 lake bath quack water farm 45 ostrich fish frog 40 boat snail dinosaur 30 bread shoe seal whale jug',
  pig: '100 piglet piggy hog 90 boar 80 bacon pork ham 75 cow sheep goat farm 65 piggy_bank hippo dog bear 60 snout mud cat horse donkey 55 tapir rhino elephant 50 sausage monkey panda lamb 45 chicken mouse koala 40 pink curly_tail plug button 30 socket nose ball owl peppa',
  sheep: '100 lamb 92 ram ewe 85 goat alpaca llama 75 wool cow farm 65 pig horse donkey shepherd 60 poodle dog deer buffalo 55 cloud sweater bull rabbit 50 field grass camel sleep 45 lion elephant chicken 40 bush cotton hedgehog wolf 30 cauliflower tree popcorn turtle caterpillar',
  rabbit: '100 bunny easter_bunny bunny_rabbit 92 hare 75 mouse guinea_pig hamster squirrel 65 cat kangaroo chinchilla rat 60 carrot easter dog fox 55 ears deer bear pet 50 hop burrow egg koala 45 pig sheep donkey 40 magician hat panda 30 fluffy cherry snail bee mask',
  snail: '100 garden_snail snails 90 slug 75 shell worm seashell 65 turtle tortoise caterpillar 60 slow slime insect hermit_crab 55 snake spiral bug beetle 50 garden lettuce crab spider 45 frog lollipop leaf 40 swirl cinnamon_roll octopus 30 maze rose donut swan target hypnosis',
  spider: '100 tarantula spiders 88 black_widow scorpion daddy_long_legs 80 insect bug ant beetle 75 web spider_web tick mosquito 65 fly crab cockroach bee 60 octopus spiderman cobweb 50 ladybird caterpillar wasp halloween 45 lobster squid legs 40 snowflake poison scary 30 sun flea hand virus turtle witch',
  crab: '100 crabs hermit_crab 90 lobster 80 shrimp prawn crayfish 70 scorpion spider claw 65 octopus sea beach 60 turtle fish starfish jellyfish 55 shell ocean squid bug 50 sand insect beetle seafood 45 frog snail shark 40 ant pincers rock 30 cow tulip antlers muscles bull teapot',
  bee: '100 bumblebee honeybee bumble_bee honey_bee 95 wasp hornet 80 fly insect bug mosquito 75 honey ladybird butterfly 70 beehive sting moth 60 flower beetle dragonfly ant 55 bird hummingbird wings pollen 45 fish buzz caterpillar 40 yellow mouse rabbit 30 lemon submarine blimp barrel zebra',
  owl: '100 barn_owl snowy_owl 85 eagle bird hawk falcon 75 parrot penguin pigeon crow 65 bat chick feather 60 cat night tree wise 55 wing beak hedwig chicken 50 bear duck forest nest 45 pig fox ghost 40 monster mouse face moon 30 glasses koala snowman book peanut',
  bus: '100 school_bus minibus double_decker coach 85 van tram caravan 80 truck train taxi campervan 70 car ambulance trolley fire_engine 60 bus_stop wheel driver school ticket 50 subway bicycle tractor road 45 airplane boat station 40 window passengers journey 30 toaster bed house bread box',
  truck: '100 lorry pickup pickup_truck dump_truck 92 van trailer 85 fire_engine garbage_truck tractor digger 78 bus car ambulance bulldozer 70 jeep crane forklift train 60 wheel driver cargo road 50 delivery motorbike tank garage 45 boat airplane cart 40 skateboard box engine 30 boot house camera shoe wheelbarrow',
  bicycle: '100 bike cycle push_bike mountain_bike bmx 88 motorbike motorcycle tricycle scooter moped 75 unicycle wheel tandem 65 skateboard car helmet pedal 60 roller_skates cyclist wheelchair truck 50 chain race bus glasses tyre 45 train road pram 40 handlebar cart horse 30 fan binoculars eyes tractor goggles',
  airplane: '100 plane aeroplane jet aircraft jumbo_jet 90 fighter_jet glider seaplane 82 helicopter rocket spaceship drone 72 pilot airport wing flight 65 bird parachute hot_air_balloon kite 60 sky cloud propeller holiday 50 train ship submarine car bus 45 shark fish arrow 40 dragonfly boomerang windmill 30 cross fan sword surfboard',
  train: '100 steam_train locomotive choo_choo express 90 tram subway underground metro 80 railway carriage track thomas 72 bus truck roller_coaster 65 station engine tractor car 60 steam ticket tunnel wagon 50 airplane ship van bridge 45 caterpillar whistle conductor 40 smoke caravan crane 30 snake toaster factory blocks tank',
  boat: '100 sailboat sailing_boat sailing_ship rowing_boat dinghy 95 yacht ship 85 pirate_ship canoe ferry kayak raft 72 submarine sail speedboat titanic 65 captain anchor pirate sailor 60 sea lake ocean harbour 50 fish island whale airplane car 45 surfboard flag fishing 40 shark bathtub paddle 30 hat bowl watermelon iron shoe tent',
  turtle: '100 sea_turtle turtles 95 tortoise terrapin 75 frog lizard crocodile 68 snail crab shell 62 fish seal whale octopus 58 sea snake ladybird beetle 50 lettuce slow beach dinosaur 45 spider bear hedgehog insect 40 island ninja mouse 30 bee flower monkey helmet pear sock',
  crown: '100 crowns 95 tiara 85 king queen princess prince 72 royal throne castle 65 hat jewel diamond gold ring 60 necklace birthday fairy knight 50 treasure christmas_cracker helmet kingdom 45 star medal burger_king 40 wizard mountain cake 30 fence hedgehog graph grass fire teeth',
  strawberry: '100 strawberries berry 90 raspberry blueberry blackberry 80 cherry fruit 72 apple watermelon grapes pineapple 65 jam peach pear plum orange 60 cream tomato lemon ice_cream 50 cake smoothie dessert pepper radish 45 carrot yogurt summer 40 pizza heart garden 30 ladybird diamond guitar_pick ghost tooth',
  pineapple: '100 pineapples ananas 80 mango coconut fruit 72 banana melon watermelon papaya 65 orange lemon strawberry pear apple 60 kiwi peach grapes tropical 55 juice palm_tree cocktail 50 pizza spongebob beach pumpkin 45 cactus carrot turnip vase 40 plant corn vegetable 30 hedgehog grenade beetroot hair egg king',
  watermelon: '100 water_melon watermelon_slice melon 80 fruit pumpkin 75 cantaloupe pineapple kiwi 70 strawberry apple orange lime 65 pear grapes peach mango coconut 60 summer lemon seeds 50 pizza banana cucumber juice 45 ball picnic slice basketball 40 cheese gooseberry egg 30 beach_ball sandwich globe cake tent cushion',
  grapes: '100 bunch_of_grapes grape 85 blueberry cherries cherry 78 raisin fruit wine 72 berry blackberry strawberry plum 65 olive apple watermelon orange 60 vineyard pear lemon juice 50 pea banana pineapple tomato 45 bubbles balloons marbles 40 flower tree broccoli 30 caterpillar raspberry clover paw potato music_note',
  hamburger: '100 burger cheeseburger big_mac beefburger 82 sandwich hot_dog 75 fries fast_food mcdonalds steak 70 bun taco kebab pizza 65 bread chips cheese meat 60 lettuce toast bagel lunch 50 pancake sausage ketchup tomato 45 cake donut pie dinner 40 macaron hat bed 30 stone iron helmet bread_bin turtle',
  cake: '100 birthday_cake chocolate_cake wedding_cake gateau 92 cupcake muffin 85 pie birthday dessert cheesecake 75 candle party icing 70 donut cookie pancake brownie 65 bread ice_cream pudding sweet 60 cream chocolate waffle 50 pizza sandwich strawberry burger 45 present balloon celebration 40 drum oven sugar 30 castle hat bucket table pot',
  castle: '100 palace sand_castle sandcastle 95 fort fortress 85 tower mansion 75 king queen knight princess 70 house church temple dungeon 65 crown kingdom disneyland drawbridge 60 building bridge dragon wall 50 school lighthouse skyscraper prison 45 windmill tent hotel 40 gate throne barn 30 factory rocket table chess city',
  tent: '100 tepee teepee tipi wigwam 85 camping campsite camp 72 hut igloo sleeping_bag 65 campfire marquee circus 60 house cabin caravan shelter 55 pyramid festival scout 50 mountain castle forest triangle 45 umbrella parachute barn 40 cave arch volcano 30 slide ladder pizza hat roof bread',
  'hot air balloon': '100 air_balloon hot_air_ballon hot_balloon 92 balloon 85 blimp zeppelin airship 75 parachute 65 airplane helicopter kite 60 sky basket cloud flight 55 rocket glider jellyfish 50 light_bulb ufo bird 45 bubble travel up 40 mushroom tree umbrella wind 30 cupcake chef ice_cream onion lollipop brain',
  guitar: '100 electric_guitar acoustic_guitar bass 92 ukulele banjo 85 violin cello mandolin 75 music harp instrument lute 65 piano drums trumpet flute 60 rock_band song concert saxophone 50 microphone strings singer elvis 45 radio headphones dance 40 frying_pan spoon paddle 30 pear shovel bowling_pin racket key bottle',
  bed: '100 double_bed bunk_bed bunkbed 90 cot mattress crib 82 sofa hammock couch 75 pillow blanket bedroom sleep 68 duvet furniture chair sleeping_bag 60 dream night pyjamas hotel 50 table bench hospital desk 45 cushion wardrobe lamp 40 carpet teddy_bear bathtub 30 phone chocolate book door sledge envelope',
  whale: '100 blue_whale orca killer_whale humpback 88 dolphin 80 shark fish narwhal 72 seal walrus submarine 65 sea ocean hippo 60 octopus turtle manatee penguin 55 fin water moby_dick 50 squid boat swim jellyfish 45 fountain ship elephant 40 seagull island teapot 30 snail pineapple potato slipper spoon duck',
  television: '100 tv telly tv_set 88 screen monitor computer 75 radio laptop tablet 68 cinema film movie remote_control 60 phone antenna microwave channel 55 cartoon news games_console sofa 50 camera picture frame video 45 toaster projector washing_machine 40 window oven speaker 30 box fridge easel robot aquarium maze',
  shoe: '100 sneaker trainer trainers running_shoe 92 boot sandal high_heel slipper 82 sock football_boot flip_flop ice_skate 72 foot laces roller_skate 65 clothes leg heel toes 60 hat pants glove ankle 50 walk football ballet 45 sole horseshoe shirt 40 iron cinderella ski 30 potato whale snail duck cap mouse',
  fork: '100 forks pitchfork 90 spoon knife spork 80 cutlery trident 70 plate rake chopsticks 65 kitchen dinner whisk ladle 60 food spatula lunch tongs 50 bowl spaghetti restaurant pan 45 comb brush broom 40 paintbrush shovel toothbrush devil 30 hand twig feather cactus pencil tulip',
  snowflake: '100 snow_flake snow snowflakes 85 ice frost ice_crystal 78 winter snowball hail 72 snowman star christmas 65 cold freezer blizzard frozen 60 crystal asterisk north_pole 50 rain cloud weather sledge 45 firework sparkle elsa 40 spider cobweb compass 30 tree flower twig windmill cross scarecrow',
  shark: '100 great_white hammerhead great_white_shark 88 fish piranha barracuda 80 whale dolphin swordfish orca 70 fin jaws teeth 65 crocodile sea stingray eel 60 ocean octopus tuna alligator 55 surfer goldfish submarine seal 50 danger bite jellyfish 45 turtle dinosaur wolf 40 boat bird airplane 30 beach crab rocket ribbon spoon',
  lion: '100 lioness lion_cub king_of_the_jungle 90 tiger leopard panther cheetah 80 cat mane jaguar lynx 72 bear wolf jungle safari 65 dog roar gorilla monkey 60 africa giraffe zebra elephant 55 fox zoo horse king 50 sheep hedgehog bull 45 kitten rabbit pig 40 sun sunflower hair 30 flower explosion biscuit teddy_bear cookie',
  horse: '100 pony foal stallion mare racehorse 92 donkey zebra unicorn mule 80 deer cow camel 74 dog llama goat reindeer 66 riding cowboy saddle farm 60 sheep giraffe bull wolf 55 jockey race stable moose 50 pig cat lion hay 45 carrot elephant cart 40 knight horseshoe polo 30 sofa kangaroo dinosaur centaur table fox',
  elephant: '100 elephants mammoth 90 dumbo 78 rhino hippo 70 trunk tusk giraffe 65 zebra safari buffalo zoo 60 lion camel cow anteater 55 africa horse circus tapir 50 mouse bear monkey pig 45 whale dinosaur india 40 peanut ears turtle 30 snail butterfly hairdryer hose teapot dog',
  giraffe: '100 giraffes 78 zebra llama camel 72 horse deer okapi 66 ostrich elephant long_neck safari 60 dinosaur donkey zoo antelope 55 lion flamingo cow goat 50 swan leopard rhino dog 45 africa brontosaurus tall 40 snake cat crane kangaroo 30 ladder street_light spoon periscope banjo tree',
  octopus: '100 octopuses octopi 92 squid jellyfish 80 tentacle cuttlefish kraken 70 crab fish starfish 65 sea shark lobster whale 60 ocean spider seahorse sea_monster 50 turtle shrimp eel ink 45 ursula alien aquarium 40 mop ghost tree beach 30 balloon light_bulb chicken hair cloud wig umbrella',
  camel: '100 dromedary camels 80 llama alpaca 75 desert horse donkey 68 hump giraffe zebra 62 cow goat deer sheep 58 egypt sand pyramid elephant 50 dog lion oasis dinosaur 45 cactus antelope buffalo bull 40 snake moose rhino 30 mountain castle turtle sofa crocodile glove',
  penguin: '100 penguins emperor_penguin pingu 82 puffin bird 75 seal duck seagull 70 ice polar_bear south_pole antarctica 65 owl chicken pigeon goose 60 snow walrus snowman fish 55 swan parrot turkey crow 50 madagascar winter igloo eagle 45 whale dolphin suit 40 waiter wing ghost 30 egg teapot bottle bowling_pin mole pear',
  frog: '100 frogs tree_frog 95 toad 85 tadpole newt 72 lizard turtle gecko 66 crocodile snake pond 60 kermit prince princess jump 55 fish duck kangaroo grasshopper 50 lily_pad fly green swamp 45 mouse bear chicken 40 pig hippo monkey rabbit 30 teddy_bear heart cushion glasses crab yacht',
  kangaroo: '100 kangaroos roo joey 92 wallaby 75 koala rabbit australia 66 dinosaur squirrel mouse 60 jump deer fox dog 55 boxing pouch lizard wolf 50 monkey giraffe rat bear 45 frog llama cat 40 donkey hop horse goat 30 dancer seal bird dragon boomerang crocodile',
  hedgehog: '100 sonic hedgehogs 95 porcupine echidna 72 mole mouse badger 66 squirrel rat hamster spikes 60 beaver raccoon rabbit pig 55 fox skunk armadillo quill 50 cactus dinosaur stegosaurus anteater 45 bear pufferfish forest 40 bird lion fish dragon 30 pineapple hairbrush turtle crown snail bush',
  pants: '100 trousers jeans leggings slacks 90 shorts tights overalls 80 skirt clothes underwear pyjamas 72 shirt belt dress suit 65 legs jacket sock zip 60 coat t_shirt boot sweater 50 shoe hat uniform pocket 45 towel washing_line glove 40 door bridge goal 30 castle tooth fridge table curtains book',
  lighthouse: '100 light_house lighthouses 80 tower beacon 72 light castle windmill 65 sea building ship harbour 60 house church rocket skyscraper 55 torch lamp boat chimney 50 beach rocks island coast 45 eiffel_tower candle bridge ocean 40 street_light factory flagpole 30 traffic_cone pencil salt_shaker bottle robot chess_piece barber',
  windmill: '100 wind_mill wind_turbine turbine 80 mill netherlands holland 72 fan pinwheel propeller 65 house barn lighthouse farm 60 wind helicopter tower church 55 electricity watermill castle energy 50 building flour airplane tulip 45 don_quixote cottage field 40 flower clover bow 30 butterfly scarecrow star cross bow_tie flag',
  bridge: '100 drawbridge suspension_bridge footbridge golden_gate_bridge 75 river road tunnel arch 70 aqueduct tower_bridge pier 65 castle motorway water train_track 60 rainbow building car gate 55 fence crossing railway dam 50 london boat slide canal 45 ladder house igloo 40 hill wall swing 30 bed cage harp watermelon caterpillar cap',
  helicopter: '100 chopper helicopters copter 88 airplane drone 80 plane jet aircraft 72 propeller rocket spaceship 66 pilot sky hot_air_balloon parachute 60 fly police ambulance rescue 55 army submarine tank bird 50 fan boat car dragonfly 45 ufo windmill train 40 sledge fish whale 30 duck mosquito snail blender shoe cherry',
  submarine: '100 sub yellow_submarine u_boat 80 boat ship 74 periscope underwater torpedo 68 sea ocean whale diver 62 shark fish titanic yacht 56 airplane rocket spaceship blimp 50 navy captain helicopter tank 45 beatles car train anchor 40 potato sausage teapot 30 ladybird hat snail lemon slipper washing_machine',
  tractor: '100 tractors farm_tractor 84 digger truck bulldozer 78 combine_harvester lorry farm 72 farmer trailer car van 66 plough jeep bus forklift 60 train wheel field steamroller 55 crane fire_engine bicycle engine 50 hay barn motorbike pram 45 cow mud tank 40 wheelchair skateboard cart 30 snail horse shoe glasses camera',
  skateboard: '100 skate_board longboard skateboards 85 scooter roller_skates snowboard 76 surfboard skate_park skate 70 bicycle roller_blades ramp 62 car wheel sledge ski 56 truck bus tony_hawk helmet 50 train trick cart sport 45 boat road pram 40 plank board hot_dog 30 potato caterpillar canoe sheep banana sausage bandage',
  hammer: '100 hammers sledgehammer 95 mallet 84 axe pickaxe nail 76 screwdriver tool tools saw 70 wrench spanner drill builder 62 toolbox wood thor chisel 55 shovel pliers carpenter hoe 50 rake knife scythe sword 45 gavel judge golf_club 40 umbrella street_light flag 30 mop toothbrush mushroom hairdryer sign bird',
  camera: '100 cameras digital_camera polaroid 85 photo picture photograph 78 video film photographer webcam 70 lens selfie flash 62 phone television projector screen 56 tripod binoculars microscope memory 50 movie computer laptop radio 45 paparazzi telescope album 40 tourist frame microwave 30 washing_machine box oven eye bag clock',
  toothbrush: '100 tooth_brush electric_toothbrush toothbrushes 82 toothpaste brush 74 tooth teeth floss dentist 68 hairbrush comb paintbrush 62 bathroom mouthwash razor broom 56 mouth sink soap mirror 50 fork spoon mop smile 45 shaver morning pencil 40 stick knife golf_club bone 30 banana hammer torch rake straw baguette',
  flamingo: '100 flamingos pink_flamingo 84 heron stork crane ostrich 78 bird swan pelican 70 goose duck peacock 64 pink parrot emu chicken 58 seagull turkey feather zoo 50 lake lagoon wing penguin 45 giraffe owl beach eagle 40 legs camel dinosaur llama 30 question_mark street_light snake hook fish dog',
  teapot: '100 tea_pot teapots 92 kettle 82 coffee_pot jug tea 74 cup teacup pot 68 coffee mug saucer pitcher 62 kitchen boil steam milk 56 pan vase spout sugar_bowl 50 breakfast watering_can biscuit bottle 45 genie_lamp bowl alice_in_wonderland 40 perfume elephant whale 30 bird radish cauldron beaker helmet snowman',
  'palm tree': '100 palm coconut_tree palmtree 85 tree 78 coconut beach island 70 tropical jungle bamboo plant 64 hawaii holiday sand leaf 58 banana desert paradise date 52 fern bush oak cactus 48 summer sea miami flower 40 pineapple umbrella parrot windmill 30 firework fan feather_duster broom octopus shuttlecock spider hair',
}

// Anything in the same small group is a little near; in the same big one, a bit less.
const GROUPS: Record<string, [number, string]> = {
  farm: [55, 'dog cat cow pig sheep goat horse donkey duck chicken hen rooster turkey goose bull lamb pony calf puppy kitten'],
  wild: [55, 'lion tiger elephant giraffe zebra camel bear monkey gorilla hippo rhino leopard cheetah kangaroo koala panda wolf fox deer moose hyena buffalo crocodile antelope'],
  small: [50, 'mouse rat rabbit hedgehog squirrel hamster mole beaver raccoon badger skunk ferret otter weasel guinea_pig frog toad lizard turtle tortoise snail snake'],
  sea: [55, 'fish shark whale dolphin octopus squid crab lobster shrimp seal walrus jellyfish starfish seahorse eel turtle stingray salmon clownfish'],
  birds: [55, 'bird duck owl penguin flamingo swan goose chicken parrot eagle pigeon seagull crow ostrich peacock turkey robin hen woodpecker pelican stork vulture hawk'],
  bugs: [55, 'bee butterfly spider snail ant fly wasp beetle ladybird caterpillar mosquito worm moth dragonfly scorpion grasshopper cockroach slug insect bug flea cricket'],
  animals: [32, 'animal pet creature mammal bat dinosaur dragon unicorn monster sloth armadillo llama alpaca anteater platypus'],
  fruit: [55, 'fruit apple banana strawberry pineapple watermelon grapes orange lemon pear cherry peach plum mango kiwi melon coconut raspberry blueberry lime apricot fig avocado'],
  vegetables: [50, 'vegetable carrot mushroom potato tomato onion broccoli pea corn cucumber pumpkin pepper lettuce cabbage radish turnip beetroot celery bean aubergine garlic'],
  meals: [50, 'pizza hamburger hot_dog sandwich taco fries bread cheese pasta spaghetti soup salad steak sausage toast egg pie sushi noodles rice kebab burrito'],
  sweets: [55, 'cake donut lollipop ice_cream cookie candy chocolate cupcake pudding pancake waffle biscuit sweet popsicle muffin croissant jelly dessert brownie marshmallow'],
  food: [32, 'food snack breakfast lunch dinner supper fruit_salad butter jam honey milk juice tea coffee'],
  clothes: [45, 'hat t-shirt sock pants crown glasses shoe umbrella shirt dress skirt coat jacket scarf glove mitten boot belt tie shorts sweater cap slipper sandal underwear clothes bag necklace watch ring'],
  road: [55, 'car bus truck bicycle train tractor skateboard van motorbike scooter taxi ambulance fire_engine tram jeep digger caravan lorry bulldozer roller_skates'],
  air: [55, 'airplane helicopter hot_air_balloon rocket spaceship ufo jet drone parachute kite glider blimp satellite'],
  water: [55, 'boat submarine ship canoe yacht ferry raft kayak speedboat surfboard jet_ski'],
  vehicles: [34, 'vehicle transport wheel engine cart wagon sledge pram wheelchair tank crane'],
  buildings: [48, 'house castle tent lighthouse windmill bridge church tower barn hut igloo skyscraper school hospital palace temple pyramid shop hotel factory building garage shed cabin'],
  weather: [48, 'sun cloud rainbow lightning snowflake moon star rain snow storm wind tornado thunder fog hail ice weather sky sunset planet hurricane'],
  plants: [48, 'tree flower cactus palm_tree mushroom leaf bush grass plant rose tulip sunflower forest garden branch seaweed ivy fern log root'],
  tools: [45, 'hammer scissors pencil key ladder saw axe drill screwdriver wrench shovel rake nail pliers tool knife brush broom bucket rope needle ruler paintbrush'],
  kitchen: [48, 'cup fork teapot spoon knife plate bowl pan kettle glass bottle mug oven toaster fridge jug whisk pot microwave spatula'],
  home: [42, 'chair bed clock candle light_bulb television lamp table sofa desk shelf cupboard mirror carpet door window curtain furniture pillow bathtub sink toilet radio book toothbrush telephone'],
  desk: [45, 'book envelope pencil pen paper ruler eraser notebook computer laptop calculator stapler map newspaper school'],
  machines: [42, 'camera television clock light_bulb computer phone radio laptop tablet microscope robot printer battery headphones speaker calculator'],
  music: [48, 'guitar violin piano drums trumpet flute harp banjo cello saxophone instrument music microphone tambourine'],
}
/** Small group -> the big one it belongs to. */
const PART: Record<string, string> = { farm: 'animals', wild: 'animals', small: 'animals', sea: 'animals', birds: 'animals', bugs: 'animals', fruit: 'food', vegetables: 'food', meals: 'food', sweets: 'food', road: 'vehicles', air: 'vehicles', water: 'vehicles' }
// Words that say nothing about the drawing.
const EMPTY = new Set('a an the of with in on at and or my your his her its it is this that some one i think maybe no not very big small little old funny cute'.split(' '))

const singular = (word: string) =>
  word.length < 4 || word === 'glasses' ? word
  : /[^aeiou]ies$/.test(word) ? word.slice(0, -3) + 'y'
  : /(ch|sh|ss|x|z)es$/.test(word) ? word.slice(0, -2)
  : /[^sui]s$/.test(word) ? word.slice(0, -1)
  : word
const split = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(singular)
/** One string for comparing: without case, accents, spaces, plurals and "a". */
const key = (text: string) => {
  const words = split(text)
  while (words.length > 1 && EMPTY.has(words[0])) words.shift()
  return words.join('')
}

/** answer -> related word -> score, as written above. */
export const NEAR: Record<string, Record<string, number>> = Object.fromEntries(
  Object.entries(WORDS).map(([answer, text]) => {
    const list: Record<string, number> = {}
    let score = 0
    for (const word of text.split(' '))
      if (/^\d+$/.test(word)) score = Number(word)
      else list[word.replaceAll('_', ' ')] = score
    return [answer, list]
  }),
)
const LISTS = new Map(Object.entries(NEAR).map(([answer, list]) => [key(answer), new Map(Object.entries(list).reverse().map(([word, score]) => [key(word), score]))]))
const SETS = new Map(Object.entries(GROUPS).map(([name, [, text]]) => [name, new Set([...text.split(' ').map((x) => key(x.replaceAll('_', ' '))), key(name)])]))
const ALL = new Set([...LISTS].flatMap(([answer, list]) => [answer, ...list.keys()]).concat([...SETS.values()].flatMap((x) => [...x])))

function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

function group(a: string, b: string) {
  let best = 0
  const big = (word: string) => new Set([...SETS].filter(([, words]) => words.has(word)).map(([name]) => PART[name] ?? name))
  for (const [name, words] of SETS) if (words.has(a) && words.has(b)) best = Math.max(best, GROUPS[name][0])
  if (!best) for (const name of big(a)) if (big(b).has(name)) best = Math.max(best, GROUPS[name][0])
  return best
}

function spelled(guess: string, answer: string) {
  if (guess.length < 3 || answer.length < 4) return 0
  const alike = 1 - distance(guess, answer) / Math.max(guess.length, answer.length)
  return alike >= 0.6 ? Math.round(Math.min(alike, 0.95) * 90) : 0
}

/** One word, or a phrase taken as one. */
function one(guess: string, answer: string) {
  if (guess === answer) return 100
  const list = LISTS.get(answer)
  const said = list?.get(guess)
  if (said) return said
  let best = Math.max(group(guess, answer), spelled(guess, answer))
  // A related word with a typo in it.
  if (guess.length > 4 && !ALL.has(guess) && list)
    for (const [word, score] of list) if (word.length > 4 && Math.abs(word.length - guess.length) < 2 && distance(word, guess) === 1) best = Math.max(best, Math.round(Math.min(score, 95) * 0.9))
  return best
}

export function closeness(guess: string, answer: string): number {
  const b = key(answer),
    a = key(guess)
  if (!a || !b || EMPTY.has(a)) return 0
  // Spelled as typed as well: "hors" is a horse with a letter missing, not two of something.
  const whole = Math.max(one(a, b), spelled(guess.toLowerCase().replace(/[^a-z0-9]/g, ''), b))
  const words = split(guess).filter((x) => !EMPTY.has(x))
  if (whole === 100 || !words.length) return whole
  // Extra words cost a little. Typing a list of words costs a lot.
  const share = words.length > 2 ? 1.8 / words.length : 0.9
  return Math.max(whole, words.length > 1 || words[0] !== a ? Math.round(Math.max(...words.map((x) => one(x, b))) * share) : 0)
}

/** Would this text tell somebody else the answer, or all but? Looks at every word and every two or three in a row. */
export function gives(text: string, answer: string) {
  const b = key(answer),
    words = split(text)
  const near = (word: string) => one(word, b) >= 90 || spelled(word, b) >= 60 // "elefant" tells as much as "elephant"
  return words.some((_, i) => [1, 2, 3].some((n) => near(words.slice(i, i + n).join('')))) || words.join('').includes(b)
}

/** Is it, or does it hold, a word from the lists? Tells "sausage" from "asdf". */
export const known = (text: string) => ALL.has(key(text)) || split(text).some((x) => !EMPTY.has(x) && ALL.has(x))
