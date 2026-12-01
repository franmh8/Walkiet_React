import React, {useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {ActivityIndicator, Animated, PanResponder, Platform, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle} from 'react-native';
import {ProfileIcon} from '../profile/ProfileIcon';

const ACTION_WIDTH=88,TRAY_WIDTH=ACTION_WIDTH*2;
export function ChatThreadPressTarget({children,style,id,name,muted,revealed,onReveal,onBegin,onOpen,onOptions,onDelete,onMute,onError}: {
  children:ReactNode;style:StyleProp<ViewStyle>;id:string;name:string;muted:boolean;revealed:boolean;
  onReveal:(open:boolean)=>void;onBegin:()=>void;onOpen:()=>void;onOptions:()=>void;onDelete:()=>void;
  onMute:()=>Promise<void>;onError:(message:string)=>void;
}) {
  const live=useRef({revealed,onReveal,onBegin,onOpen,onOptions,onDelete,onMute,onError});
  live.current={revealed,onReveal,onBegin,onOpen,onOptions,onDelete,onMute,onError};
  const consumed=useRef(false),start=useRef({x:0,y:0}),from=useRef(0),running=useRef(false),mounted=useRef(true);
  const [busy,setBusy]=useState(false);const offset=useRef(new Animated.Value(0)).current;
  const trayOpacity=useMemo(()=>offset.interpolate({inputRange:[-TRAY_WIDTH,-1,0],outputRange:[1,1,0],extrapolate:'clamp'}),[offset]);
  const snap=(open:boolean)=>Animated.timing(offset,{toValue:open?-TRAY_WIDTH:0,duration:170,useNativeDriver:Platform.OS!=='web'}).start();
  useEffect(()=>{snap(revealed);},[revealed]);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;offset.stopAnimation();};},[offset]);
  const options=()=>{if(!running.current){consumed.current=true;live.current.onOptions();}};
  const pan=useMemo(()=>PanResponder.create({
    onMoveShouldSetPanResponderCapture:(_event,g)=>!running.current&&Math.abs(g.dx)>14&&Math.abs(g.dx)>Math.abs(g.dy)*1.4&&(g.dx<0||live.current.revealed),
    onPanResponderGrant:()=>{consumed.current=true;from.current=live.current.revealed?-TRAY_WIDTH:0;offset.stopAnimation(value=>{from.current=value;});},
    onPanResponderMove:(_event,g)=>{offset.setValue(Math.max(-TRAY_WIDTH,Math.min(0,from.current+g.dx)));},
    onPanResponderRelease:(_event,g)=>{
      const open=g.dx>32?false:g.dx<-48||g.vx<-.5&&g.dx<-24?true:live.current.revealed;
      snap(open);live.current.onReveal(open);
    },
    onPanResponderTerminate:()=>{snap(live.current.revealed);},
    onPanResponderTerminationRequest:()=>true,
  }),[]);
  const flat=StyleSheet.flatten(style)||{};
  const mute=async()=>{
    if(running.current)return;running.current=true;setBusy(true);
    try{await live.current.onMute();}
    catch(error){if(mounted.current)live.current.onError(error instanceof Error?error.message:'No se pudo cambiar el silencio del chat.');}
    finally{running.current=false;if(mounted.current)setBusy(false);}
  };
  return <View testID={`chat-row-${id}`} style={[{marginBottom:flat.marginBottom||0,borderRadius:flat.borderRadius||0,overflow:'hidden'},Platform.OS==='web'?{touchAction:'pan-y'} as ViewStyle:undefined]} {...pan.panHandlers}
    onTouchStart={event=>{const touch=event.nativeEvent.touches[0];if(touch)start.current={x:touch.pageX,y:touch.pageY};}}
    onTouchMove={event=>{const touch=event.nativeEvent.touches[0];if(touch&&Math.hypot(touch.pageX-start.current.x,touch.pageY-start.current.y)>10)consumed.current=true;}}>
    <Animated.View testID={`chat-swipe-actions-${id}`} pointerEvents={revealed?'auto':'none'} accessibilityElementsHidden={!revealed}
      importantForAccessibility={revealed?'auto':'no-hide-descendants'} aria-hidden={!revealed} style={[styles.tray,{opacity:trayOpacity}]}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${muted?'Activar avisos del chat':'Silenciar chat'} ${name}`} disabled={busy}
        onPress={()=>{void mute();}} style={[styles.action,styles.mute]}>
        {busy?<ActivityIndicator color="#fff"/>:<ProfileIcon name={muted?'bell':'bell-off'} size={23} color="#fff"/>}
        <Text style={styles.label}>{muted?'Activar':'Silenciar'}</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Eliminar chat ${name}`} disabled={busy}
        onPress={()=>live.current.onDelete()} style={[styles.action,styles.remove]}>
        <ProfileIcon name="trash-2" size={23} color="#fff"/><Text style={styles.label}>Eliminar</Text>
      </TouchableOpacity>
    </Animated.View>
    <Animated.View style={{backgroundColor:flat.backgroundColor,transform:[{translateX:offset}]}}>
      <TouchableOpacity style={[style,{marginBottom:0}]} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`Abrir chat ${name}`}
        accessibilityHint="Desliza a la izquierda o mantén presionado para ver opciones."
        accessibilityActions={[{name:'activate',label:'Abrir chat'},{name:'longpress',label:'Opciones del chat'}]}
        onAccessibilityAction={event=>{if(event.nativeEvent.actionName==='longpress')options();else if(event.nativeEvent.actionName==='activate')live.current.onOpen();}}
        onPressIn={()=>{consumed.current=false;live.current.onBegin();}} onLongPress={options} delayLongPress={450}
        onPress={()=>{if(!consumed.current&&!running.current){if(live.current.revealed)live.current.onReveal(false);else live.current.onOpen();}}}
        {...(Platform.OS==='web'?{
          onContextMenu:(event:any)=>{event.preventDefault();options();},
          onKeyDown:(event:any)=>{if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){event.preventDefault();options();}},
        }:{})}
      >{children}</TouchableOpacity>
    </Animated.View>
  </View>;
}
const styles=StyleSheet.create({
  tray:{position:'absolute',top:0,right:0,bottom:0,width:TRAY_WIDTH,flexDirection:'row'},
  action:{width:ACTION_WIDTH,alignItems:'center',justifyContent:'center',gap:5},
  mute:{backgroundColor:'#475569'},remove:{backgroundColor:'#be123c'},
  label:{color:'#fff',fontSize:12,fontWeight:'700'},
});
