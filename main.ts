//  ---------------------------------------------------------------
//  CROSSY ROAD for BBC micro:bit V2  (MakeCode Python)
//  Row 0 = top of screen, row 4 = bottom. Player starts at the bottom.
//  Controls: A = left, B = right, A+B or LOGO touch = forward
//  ---------------------------------------------------------------
//  ---- game state ----
//  0 = start screen, 1 = playing, 2 = crashed (animation), 3 = game over (waiting)
let game_state = 0
let score = 0
let player_x = 2
let player_y = 4
let dirty = true
//  True when the screen must be redrawn
let road_streak = 0
//  how many road lanes in a row were generated
let base_interval = 650
//  base vehicle step time in ms (smaller = faster)
//  ---- world: 5 lanes x 5 cells, flat list. cell[y*5 + x] != 0 means vehicle ----
let cell = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
let lane_active = [0, 0, 0, 0, 0]
//  1 = road lane, 0 = safe lane
let lane_dir = [1, 1, 1, 1, 1]
//  1 = moves right, -1 = moves left
let lane_interval = [600, 600, 600, 600, 600]
let lane_timer = [0, 0, 0, 0, 0]
//  ---- input state ----
let pending = false
let saw_a = false
let saw_b = false
let window_end = 0
let wait_release = false
let forward_request = false
//  ---- start screen state ----
let intro_shown = false
let anim_next = 0
let anim_frame = 0
//  ---------------------------------------------------------------
//  INPUT: returns 0 = nothing, 1 = LEFT (A), 2 = RIGHT (B), 3 = FORWARD (A+B or logo)
//  A short 250 ms window lets A+B be pressed "almost" together.
//  After an action, both buttons must be released before the next one,
//  so a single press never causes multiple moves.
//  ---------------------------------------------------------------
function poll_input(): number {
    
    if (forward_request) {
        forward_request = false
        return 3
    }
    
    let a = input.buttonIsPressed(Button.A)
    let b = input.buttonIsPressed(Button.B)
    let now = input.runningTime()
    let action = 0
    if (wait_release) {
        if (!a && !b) {
            wait_release = false
        }
        
    } else if (pending) {
        if (a) {
            saw_a = true
        }
        
        if (b) {
            saw_b = true
        }
        
        if (now >= window_end) {
            pending = false
            wait_release = true
            if (saw_a && saw_b) {
                action = 3
            } else if (saw_a) {
                action = 1
            } else {
                action = 2
            }
            
        }
        
    } else if (a || b) {
        pending = true
        saw_a = a
        saw_b = b
        window_end = now + 250
    }
    
    return action
}

function reset_input() {
    
    pending = false
    saw_a = false
    saw_b = false
    forward_request = false
    wait_release = true
}

//  buttons must be released before new input counts
//  ---------------------------------------------------------------
//  DIFFICULTY
//  ---------------------------------------------------------------
function update_difficulty() {
    
    base_interval = 650 - score * 30
    if (base_interval < 260) {
        base_interval = 260
    }
    
}

//  ---------------------------------------------------------------
//  WORLD GENERATION
//  ---------------------------------------------------------------
function generate_vehicle(y: number, start: number, length: number) {
    //  Occupies `length` adjacent cells starting at `start` (wraps around)
    for (let i = 0; i < length; i++) {
        cell[y * 5 + (start + i) % 5] = 1
    }
}

function pick_length(): number {
    let r = randint(0, 99)
    if (score >= 6 && r < 15) {
        return 3
    }
    
    //  larger vehicle, only later and rarely
    if (r < 50) {
        return 1
    }
    
    //  small vehicle
    return 2
}

//  normal vehicle
function can_place(y: number, start: number, length: number): boolean {
    //  The vehicle and one cell on each side must be empty -> guarantees a gap.
    //  (start + i + 4) % 5 is the same as (start + i - 1) wrapped to 0..4
    for (let i = 0; i < length + 2; i++) {
        if (cell[y * 5 + (start + i + 4) % 5] != 0) {
            return false
        }
        
    }
    return true
}

function generate_lane(y: number) {
    let length2: number;
    let s: number;
    
    //  clear the lane
    for (let x = 0; x < 5; x++) {
        cell[y * 5 + x] = 0
    }
    let make_road = false
    if (road_streak < 2 && randint(0, 99) < 75) {
        make_road = true
    }
    
    if (!make_road) {
        road_streak = 0
        lane_active[y] = 0
        return
    }
    
    road_streak += 1
    lane_active[y] = 1
    if (randint(0, 1) == 0) {
        lane_dir[y] = 1
    } else {
        lane_dir[y] = -1
    }
    
    let interval = base_interval + randint(-60, 140)
    if (interval < 200) {
        interval = 200
    }
    
    lane_interval[y] = interval
    lane_timer[y] = input.runningTime() + randint(100, interval)
    //  first vehicle
    let length1 = pick_length()
    generate_vehicle(y, randint(0, 4), length1)
    //  optional second vehicle (more likely as score grows)
    let cap = 2
    if (score >= 4) {
        cap = 3
    }
    
    let remaining = cap - length1
    let two_chance = score * 8
    if (two_chance > 60) {
        two_chance = 60
    }
    
    if (remaining >= 1 && randint(0, 99) < two_chance) {
        length2 = pick_length()
        if (length2 > remaining) {
            length2 = remaining
        }
        
        for (let t = 0; t < 6; t++) {
            s = randint(0, 4)
            if (can_place(y, s, length2)) {
                generate_vehicle(y, s, length2)
                break
            }
            
        }
    }
    
}

//  ---------------------------------------------------------------
//  GAME CONTROL
//  ---------------------------------------------------------------
function initialize_game() {
    
    score = 0
    player_x = 2
    player_y = 4
    road_streak = 0
    update_difficulty()
    //  bottom row is always a safe starting lane
    for (let x = 0; x < 5; x++) {
        cell[4 * 5 + x] = 0
    }
    lane_active[4] = 0
    //  generate the rest from the bottom upward
    for (let i = 0; i < 4; i++) {
        generate_lane(3 - i)
    }
    dirty = true
    reset_input()
}

function start_new_game() {
    
    initialize_game()
    game_state = 1
    render_game()
}

function restart_game() {
    start_new_game()
}

function check_collision(): boolean {
    if (cell[player_y * 5 + player_x] != 0) {
        return true
    }
    
    return false
}

function rotate_lane(y: number) {
    let last: number;
    let firstcell: number;
    //  Move every vehicle in the lane one cell, wrapping around the edge
    let base = y * 5
    if (lane_dir[y] > 0) {
        last = cell[base + 4]
        for (let i = 0; i < 4; i++) {
            cell[base + 4 - i] = cell[base + 3 - i]
        }
        cell[base] = last
    } else {
        firstcell = cell[base]
        for (let x = 0; x < 4; x++) {
            cell[base + x] = cell[base + x + 1]
        }
        cell[base + 4] = firstcell
    }
    
}

function update_vehicles() {
    
    let now = input.runningTime()
    for (let y = 0; y < 5; y++) {
        if (lane_active[y] == 1 && now >= lane_timer[y]) {
            rotate_lane(y)
            lane_timer[y] = now + lane_interval[y]
            dirty = true
        }
        
    }
    //  a vehicle may have moved into the player
    if (check_collision()) {
        game_state = 2
    }
    
}

function move_player_left() {
    
    if (player_x > 0) {
        player_x -= 1
        dirty = true
        if (check_collision()) {
            game_state = 2
        }
        
    }
    
}

function move_player_right() {
    
    if (player_x < 4) {
        player_x += 1
        dirty = true
        if (check_collision()) {
            game_state = 2
        }
        
    }
    
}

function move_player_forward() {
    
    if (player_y > 0) {
        player_y -= 1
        dirty = true
        if (check_collision()) {
            game_state = 2
        }
        
    } else {
        scroll_world()
    }
    
}

function scroll_world() {
    //  Player passed the top edge: the world slides down 4 rows (one row per
    //  step) and a new lane appears at the top each step. The lane the player
    //  stands on ends up on the bottom row, so the road looks continuous.
    
    for (let step = 0; step < 4; step++) {
        for (let i = 0; i < 4; i++) {
            for (let x = 0; x < 5; x++) {
                cell[(4 - i) * 5 + x] = cell[(3 - i) * 5 + x]
            }
            lane_active[4 - i] = lane_active[3 - i]
            lane_dir[4 - i] = lane_dir[3 - i]
            lane_interval[4 - i] = lane_interval[3 - i]
            lane_timer[4 - i] = lane_timer[3 - i]
        }
        generate_lane(0)
        player_y += 1
        render_game()
        basic.pause(100)
    }
    score += 1
    update_difficulty()
    //  restart vehicle timers so nothing "catches up" after the animation
    let now = input.runningTime()
    for (let y = 0; y < 5; y++) {
        lane_timer[y] = now + lane_interval[y]
    }
    dirty = true
    if (check_collision()) {
        game_state = 2
    }
    
}

//  ---------------------------------------------------------------
//  RENDERING (no clear_screen -> no flicker)
//  ---------------------------------------------------------------
function render_game() {
    for (let y = 0; y < 5; y++) {
        for (let x = 0; x < 5; x++) {
            if (x == player_x && y == player_y) {
                led.plotBrightness(x, y, 255)
            } else if (cell[y * 5 + x] != 0) {
                led.plotBrightness(x, y, 90)
            } else {
                led.unplot(x, y)
            }
            
        }
    }
}

function fill_screen(b: number) {
    for (let y = 0; y < 5; y++) {
        for (let x = 0; x < 5; x++) {
            led.plotBrightness(x, y, b)
        }
    }
}

function show_game_over() {
    
    render_game()
    beep(150, 500)
    basic.pause(300)
    for (let i = 0; i < 3; i++) {
        fill_screen(255)
        basic.pause(100)
        basic.clearScreen()
        basic.pause(100)
    }
    basic.showIcon(IconNames.Skull)
    basic.pause(700)
    basic.showString("GAME OVER")
    basic.showString("SCORE")
    basic.showNumber(score)
    basic.showIcon(IconNames.Skull)
    game_state = 3
    reset_input()
}

//  ---------------------------------------------------------------
//  STATE HANDLERS (one call = one tick of ~20 ms)
//  ---------------------------------------------------------------
function start_tick() {
    
    if (!intro_shown) {
        intro_shown = true
        basic.showString("CROSSY")
        reset_input()
        return
    }
    
    let act = poll_input()
    if (act != 0) {
        start_new_game()
        return
    }
    
    let now = input.runningTime()
    if (now >= anim_next) {
        anim_next = now + 220
        anim_frame = (anim_frame + 1) % 5
        //  little demo: a car driving across the middle, player waiting below
        basic.clearScreen()
        led.plotBrightness(anim_frame, 2, 90)
        led.plotBrightness((anim_frame + 1) % 5, 2, 90)
        led.plotBrightness(2, 4, 255)
    }
    
}

function beep(freq: number, ms: number) {
    //  plays a tone in the background, so the game does not wait for it
    music.play(music.tonePlayable(freq, ms), music.PlaybackMode.InBackground)
}

function play_tick() {
    
    let act = poll_input()
    if (act == 1) {
        beep(440, 60)
        //  left: short pip
        move_player_left()
    } else if (act == 2) {
        beep(523, 60)
        //  right: short pip, slightly higher
        move_player_right()
    } else if (act == 3) {
        beep(880, 350)
        //  forward: long piiiip
        move_player_forward()
    }
    
    if (game_state == 1) {
        update_vehicles()
    }
    
    if (game_state == 1 && dirty) {
        render_game()
        dirty = false
    }
    
    if (game_state == 2) {
        show_game_over()
    }
    
}

function game_over_tick() {
    let act = poll_input()
    if (act == 3) {
        restart_game()
    } else if (act != 0) {
        //  A or B alone: show the score again
        basic.showNumber(score)
        basic.showIcon(IconNames.Skull)
        reset_input()
    }
    
}

//  ---- logo touch = move forward (useful in the simulator) ----
input.onLogoEvent(TouchButtonEvent.Pressed, function on_logo_pressed() {
    
    forward_request = true
})
reset_input()
basic.forever(function on_forever() {
    if (game_state == 0) {
        start_tick()
    } else if (game_state == 1) {
        play_tick()
    } else if (game_state == 3) {
        game_over_tick()
    }
    
    basic.pause(20)
})
