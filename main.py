# ---------------------------------------------------------------
# CROSSY ROAD for BBC micro:bit V2  (MakeCode Python)
# Row 0 = top of screen, row 4 = bottom. Player starts at the bottom.
# Controls: A = left, B = right, A+B or LOGO touch = forward
# ---------------------------------------------------------------

# ---- game state ----
# 0 = start screen, 1 = playing, 2 = crashed (animation), 3 = game over (waiting)
game_state = 0
score = 0
player_x = 2
player_y = 4
dirty = True            # True when the screen must be redrawn
road_streak = 0         # how many road lanes in a row were generated
base_interval = 650     # base vehicle step time in ms (smaller = faster)

# ---- world: 5 lanes x 5 cells, flat list. cell[y*5 + x] != 0 means vehicle ----
cell: List[number] = [0, 0, 0, 0, 0,
                      0, 0, 0, 0, 0,
                      0, 0, 0, 0, 0,
                      0, 0, 0, 0, 0,
                      0, 0, 0, 0, 0]
lane_active: List[number] = [0, 0, 0, 0, 0]    # 1 = road lane, 0 = safe lane
lane_dir: List[number] = [1, 1, 1, 1, 1]       # 1 = moves right, -1 = moves left
lane_interval: List[number] = [600, 600, 600, 600, 600]
lane_timer: List[number] = [0, 0, 0, 0, 0]

# ---- input state ----
pending = False
saw_a = False
saw_b = False
window_end = 0
wait_release = False
forward_request = False

# ---- start screen state ----
intro_shown = False
anim_next = 0
anim_frame = 0


# ---------------------------------------------------------------
# INPUT: returns 0 = nothing, 1 = LEFT (A), 2 = RIGHT (B), 3 = FORWARD (A+B or logo)
# A short 250 ms window lets A+B be pressed "almost" together.
# After an action, both buttons must be released before the next one,
# so a single press never causes multiple moves.
# ---------------------------------------------------------------
def poll_input() -> number:
    global pending, saw_a, saw_b, window_end, wait_release, forward_request
    if forward_request:
        forward_request = False
        return 3
    a = input.button_is_pressed(Button.A)
    b = input.button_is_pressed(Button.B)
    now = input.running_time()
    action = 0
    if wait_release:
        if not a and not b:
            wait_release = False
    elif pending:
        if a:
            saw_a = True
        if b:
            saw_b = True
        if now >= window_end:
            pending = False
            wait_release = True
            if saw_a and saw_b:
                action = 3
            elif saw_a:
                action = 1
            else:
                action = 2
    else:
        if a or b:
            pending = True
            saw_a = a
            saw_b = b
            window_end = now + 250
    return action


def reset_input():
    global pending, saw_a, saw_b, wait_release, forward_request
    pending = False
    saw_a = False
    saw_b = False
    forward_request = False
    wait_release = True   # buttons must be released before new input counts


# ---------------------------------------------------------------
# DIFFICULTY
# ---------------------------------------------------------------
def update_difficulty():
    global base_interval
    base_interval = 650 - score * 30
    if base_interval < 260:
        base_interval = 260


# ---------------------------------------------------------------
# WORLD GENERATION
# ---------------------------------------------------------------
def generate_vehicle(y: number, start: number, length: number):
    # Occupies `length` adjacent cells starting at `start` (wraps around)
    for i in range(length):
        cell[y * 5 + (start + i) % 5] = 1


def pick_length() -> number:
    r = randint(0, 99)
    if score >= 6 and r < 15:
        return 3            # larger vehicle, only later and rarely
    if r < 50:
        return 1            # small vehicle
    return 2                # normal vehicle


def can_place(y: number, start: number, length: number) -> bool:
    # The vehicle and one cell on each side must be empty -> guarantees a gap.
    # (start + i + 4) % 5 is the same as (start + i - 1) wrapped to 0..4
    for i in range(length + 2):
        if cell[y * 5 + (start + i + 4) % 5] != 0:
            return False
    return True


def generate_lane(y: number):
    global road_streak
    # clear the lane
    for x in range(5):
        cell[y * 5 + x] = 0

    make_road = False
    if road_streak < 2 and randint(0, 99) < 75:
        make_road = True

    if not make_road:
        road_streak = 0
        lane_active[y] = 0
        return

    road_streak += 1
    lane_active[y] = 1
    if randint(0, 1) == 0:
        lane_dir[y] = 1
    else:
        lane_dir[y] = -1

    interval = base_interval + randint(-60, 140)
    if interval < 200:
        interval = 200
    lane_interval[y] = interval
    lane_timer[y] = input.running_time() + randint(100, interval)

    # first vehicle
    length1 = pick_length()
    generate_vehicle(y, randint(0, 4), length1)

    # optional second vehicle (more likely as score grows)
    cap = 2
    if score >= 4:
        cap = 3
    remaining = cap - length1
    two_chance = score * 8
    if two_chance > 60:
        two_chance = 60
    if remaining >= 1 and randint(0, 99) < two_chance:
        length2 = pick_length()
        if length2 > remaining:
            length2 = remaining
        for t in range(6):
            s = randint(0, 4)
            if can_place(y, s, length2):
                generate_vehicle(y, s, length2)
                break


# ---------------------------------------------------------------
# GAME CONTROL
# ---------------------------------------------------------------
def initialize_game():
    global score, player_x, player_y, road_streak, dirty
    score = 0
    player_x = 2
    player_y = 4
    road_streak = 0
    update_difficulty()
    # bottom row is always a safe starting lane
    for x in range(5):
        cell[4 * 5 + x] = 0
    lane_active[4] = 0
    # generate the rest from the bottom upward
    for i in range(4):
        generate_lane(3 - i)
    dirty = True
    reset_input()


def start_new_game():
    global game_state
    initialize_game()
    game_state = 1
    render_game()


def restart_game():
    start_new_game()


def check_collision() -> bool:
    if cell[player_y * 5 + player_x] != 0:
        return True
    return False


def rotate_lane(y: number):
    # Move every vehicle in the lane one cell, wrapping around the edge
    base = y * 5
    if lane_dir[y] > 0:
        last = cell[base + 4]
        for i in range(4):
            cell[base + 4 - i] = cell[base + 3 - i]
        cell[base] = last
    else:
        firstcell = cell[base]
        for x in range(4):
            cell[base + x] = cell[base + x + 1]
        cell[base + 4] = firstcell


def update_vehicles():
    global dirty, game_state
    now = input.running_time()
    for y in range(5):
        if lane_active[y] == 1 and now >= lane_timer[y]:
            rotate_lane(y)
            lane_timer[y] = now + lane_interval[y]
            dirty = True
    # a vehicle may have moved into the player
    if check_collision():
        game_state = 2


def move_player_left():
    global player_x, dirty, game_state
    if player_x > 0:
        player_x -= 1
        dirty = True
        if check_collision():
            game_state = 2


def move_player_right():
    global player_x, dirty, game_state
    if player_x < 4:
        player_x += 1
        dirty = True
        if check_collision():
            game_state = 2


def move_player_forward():
    global player_y, dirty, game_state
    if player_y > 0:
        player_y -= 1
        dirty = True
        if check_collision():
            game_state = 2
    else:
        scroll_world()


def scroll_world():
    # Player passed the top edge: the world slides down 4 rows (one row per
    # step) and a new lane appears at the top each step. The lane the player
    # stands on ends up on the bottom row, so the road looks continuous.
    global player_y, score, dirty, game_state
    for step in range(4):
        for i in range(4):
            for x in range(5):
                cell[(4 - i) * 5 + x] = cell[(3 - i) * 5 + x]
            lane_active[4 - i] = lane_active[3 - i]
            lane_dir[4 - i] = lane_dir[3 - i]
            lane_interval[4 - i] = lane_interval[3 - i]
            lane_timer[4 - i] = lane_timer[3 - i]
        generate_lane(0)
        player_y += 1
        render_game()
        basic.pause(100)
    score += 1
    update_difficulty()
    # restart vehicle timers so nothing "catches up" after the animation
    now = input.running_time()
    for y in range(5):
        lane_timer[y] = now + lane_interval[y]
    dirty = True
    if check_collision():
        game_state = 2


# ---------------------------------------------------------------
# RENDERING (no clear_screen -> no flicker)
# ---------------------------------------------------------------
def render_game():
    for y in range(5):
        for x in range(5):
            if x == player_x and y == player_y:
                led.plot_brightness(x, y, 255)
            elif cell[y * 5 + x] != 0:
                led.plot_brightness(x, y, 90)
            else:
                led.unplot(x, y)


def fill_screen(b: number):
    for y in range(5):
        for x in range(5):
            led.plot_brightness(x, y, b)


def show_game_over():
    global game_state
    render_game()
    beep(150, 500)
    basic.pause(300)
    for i in range(3):
        fill_screen(255)
        basic.pause(100)
        basic.clear_screen()
        basic.pause(100)
    basic.show_icon(IconNames.SKULL)
    basic.pause(700)
    basic.show_string("GAME OVER")
    basic.show_string("SCORE")
    basic.show_number(score)
    basic.show_icon(IconNames.SKULL)
    game_state = 3
    reset_input()


# ---------------------------------------------------------------
# STATE HANDLERS (one call = one tick of ~20 ms)
# ---------------------------------------------------------------
def start_tick():
    global intro_shown, anim_next, anim_frame
    if not intro_shown:
        intro_shown = True
        basic.show_string("CROSSY")
        reset_input()
        return
    act = poll_input()
    if act != 0:
        start_new_game()
        return
    now = input.running_time()
    if now >= anim_next:
        anim_next = now + 220
        anim_frame = (anim_frame + 1) % 5
        # little demo: a car driving across the middle, player waiting below
        basic.clear_screen()
        led.plot_brightness(anim_frame, 2, 90)
        led.plot_brightness((anim_frame + 1) % 5, 2, 90)
        led.plot_brightness(2, 4, 255)

def beep(freq: number, ms: number):
    # plays a tone in the background, so the game does not wait for it
    music.play(music.tone_playable(freq, ms), music.PlaybackMode.IN_BACKGROUND)

def play_tick():
    global dirty, game_state
    act = poll_input()
    if act == 1:
        beep(440, 60)       # left: short pip
        move_player_left()
    elif act == 2:
        beep(523, 60)       # right: short pip, slightly higher
        move_player_right()
    elif act == 3:
        beep(880, 350)      # forward: long piiiip
        move_player_forward()
    if game_state == 1:
        update_vehicles()
    if game_state == 1 and dirty:
        render_game()
        dirty = False
    if game_state == 2:
        show_game_over()


def game_over_tick():
    act = poll_input()
    if act == 3:
        restart_game()
    elif act != 0:
        # A or B alone: show the score again
        basic.show_number(score)
        basic.show_icon(IconNames.SKULL)
        reset_input()


def on_forever():
    if game_state == 0:
        start_tick()
    elif game_state == 1:
        play_tick()
    elif game_state == 3:
        game_over_tick()
    basic.pause(20)


# ---- logo touch = move forward (useful in the simulator) ----
def on_logo_pressed():
    global forward_request
    forward_request = True


input.on_logo_event(TouchButtonEvent.PRESSED, on_logo_pressed)
reset_input()
basic.forever(on_forever)